"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { Profile, Match, PlayerRatingHistory, Database } from "@/types";
import { deleteAvatar, saveAvatar } from "@/features/players/server/avatarStorage";
import { computeSessionLeaderboard } from "@/features/sessions/utils/sessionLeaderboard";
import { courtNamesAtTheTime } from "@/features/activity/server/courtNamesAtTheTime";
import { courtNameInSession } from "@/lib/utils";
import { isCountedRankedSession, type SessionPlacement } from "@/features/players/utils/sessionHistory";

export async function getProfile(userId: string): Promise<Profile | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .single();

  if (error || !data) return null;
  return data as Profile;
}

export async function updateProfile(userId: string, formData: FormData) {
  const supabase = await createClient();
  // Players edit only their own profile; the id comes from the session, not the caller.
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Sign in to update your profile." };
  if (userId !== user.id) return { error: "You can only update your own profile." };

  const displayName = formData.get("displayName") as string;
  const fullName = formData.get("fullName") as string;
  const avatarUrl = formData.get("avatarUrl") as string;

  const updates: Database["public"]["Tables"]["profiles"]["Update"] = {
    updated_at: new Date().toISOString(),
  };

  if (displayName) updates.display_name = displayName;
  if (fullName) updates.full_name = fullName;
  if (formData.has("avatarUrl")) {
    if (avatarUrl === "__REMOVE__" || !avatarUrl) {
      await deleteAvatar(user.id);
      updates.avatar_url = null;
    } else {
      // The photo is saved as a file in Storage; the row keeps only its URL.
      const saved = await saveAvatar(user.id, avatarUrl);
      if (saved.error || !saved.url) return { error: saved.error || "The photo couldn't be saved." };
      updates.avatar_url = saved.url;
    }
  }

  const { error } = await supabase
    .from("profiles")
    .update(updates)
    .eq("id", user.id);

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/profile");
  revalidatePath("/admin");
  revalidatePath("/rankings");
  revalidatePath("/");
  return { success: true };
}

export async function getPlayerMatchHistory(
  userId: string,
  options: {
    limit?: number;
    includePlacements?: boolean;
    since?: string;
    until?: string;
    rankedOnly?: boolean;
  } = {}
) {
  const limit = options.limit ?? 15;
  const includePlacements = options.includePlacements ?? false;
  const rankedOnly = options.rankedOnly ?? false;
  const hasDateRange = Boolean(options.since || options.until);
  const supabase = await createClient();

  type PlayerMatchEntry = { id: string; match_id: string; team: string; created_at: string | null };
  let uniquePlayerEntries: PlayerMatchEntry[] = [];
  let preloadedMatches: Array<{
    id: string;
    session_id: string | null;
    court_id: string | null;
    format: string;
    status: string;
    team_a_score: number;
    team_b_score: number;
    winning_team: string | null;
    started_at: string | null;
    ended_at: string | null;
    is_verified: boolean;
    created_at: string;
  }> | null = null;

  if (hasDateRange) {
    // Query matches in [since, until) first via inner join on match_players so we never
    // send hundreds of lifetime match UUIDs in PostgREST `.in(...)` URL query strings.
    let rangedQuery = supabase
      .from("matches")
      .select(
        "id, session_id, court_id, format, status, team_a_score, team_b_score, winning_team, started_at, ended_at, is_verified, created_at, my_entry:match_players!inner(id, match_id, team, created_at, player_id)"
      )
      .eq("status", "completed")
      .eq("my_entry.player_id", userId)
      .order("ended_at", { ascending: false })
      .limit(limit);

    if (options.since) rangedQuery = rangedQuery.gte("ended_at", options.since);
    if (options.until) rangedQuery = rangedQuery.lt("ended_at", options.until);

    const { data: rangedMatches, error: rangedError } = await rangedQuery;
    if (rangedError || !rangedMatches || rangedMatches.length === 0) {
      if (rangedError) console.error("Error fetching ranged matches:", rangedError.message);
      return [];
    }

    const seen = new Set<string>();
    preloadedMatches = [];
    for (const row of rangedMatches as any[]) {
      if (!row?.id || seen.has(row.id)) continue;
      seen.add(row.id);
      const entry = Array.isArray(row.my_entry) ? row.my_entry[0] : row.my_entry;
      if (!entry) continue;
      uniquePlayerEntries.push({
        id: entry.id,
        match_id: row.id,
        team: entry.team,
        created_at: entry.created_at ?? row.ended_at ?? row.created_at,
      });
      const { my_entry: _ignored, ...matchCols } = row;
      preloadedMatches.push(matchCols);
    }
  } else {
    // 1. Fetch match_players entries for this user
    const { data: playerEntries, error: mpError } = await supabase
      .from("match_players")
      .select("id, match_id, team, created_at")
      .eq("player_id", userId)
      .order("created_at", { ascending: false })
      .limit(Math.max(30, limit * 2));

    if (mpError || !playerEntries || playerEntries.length === 0) {
      if (mpError) console.error("Error fetching match_players:", mpError.message);
      return [];
    }

    // Deduplicate by match_id so each match is only represented once
    const seenMatchIds = new Set<string>();
    uniquePlayerEntries = playerEntries.filter((pe) => {
      if (!pe.match_id || seenMatchIds.has(pe.match_id)) return false;
      seenMatchIds.add(pe.match_id);
      return true;
    });
  }

  const matchIds = uniquePlayerEntries.map((pe) => pe.match_id);
  if (matchIds.length === 0) return [];

  // 2. Fetch matches (if not preloaded), courts, all match_players, and sessions in parallel
  const [matchesRes, courtsRes, allMatchPlayersRes, sessionsRes] = await Promise.all([
    preloadedMatches
      ? Promise.resolve({ data: preloadedMatches, error: null })
      : supabase
          .from("matches")
          .select("id, session_id, court_id, format, status, team_a_score, team_b_score, winning_team, started_at, ended_at, is_verified, created_at")
          .in("id", matchIds),
    supabase
      .from("courts")
      .select("id, name, sort_order"),
    supabase
      .from("match_players")
      .select("match_id, player_id, team")
      .in("match_id", matchIds),
    supabase
      .from("sessions")
      .select("id, title, status, description"),
  ]);

  if (matchesRes.error) {
    console.error("Error fetching matches for player:", matchesRes.error.message);
    return [];
  }

  // 3. Fetch player profiles for all participants in these matches
  const allPlayerIds = Array.from(
    new Set((allMatchPlayersRes.data || []).map((mp) => mp.player_id).filter(Boolean))
  );

  const [{ data: profilesData }, removedCourts] = await Promise.all([
    supabase.from("profiles").select("id, full_name, display_name").in("id", allPlayerIds),
    courtNamesAtTheTime(supabase, (matchesRes.data || []).filter((m) => !m.court_id).map((m) => m.id)),
  ]);

  const profileMap = new Map((profilesData || []).map((p) => [p.id, p]));
  const courtMap = new Map((courtsRes.data || []).map((c) => [c.id, c]));
  const sessionMap = new Map((sessionsRes.data || []).map((s) => [s.id, s]));
  const matchMap = new Map((matchesRes.data || []).map((m) => [m.id, m]));

  // Optional: compute this player's leaderboard placement per session
  const placementBySessionId = new Map<string, SessionPlacement>();
  if (includePlacements) {
    const sessionIds = Array.from(
      new Set((matchesRes.data || []).map((m) => m.session_id).filter((id): id is string => Boolean(id)))
    );
    if (sessionIds.length > 0) {
      const [sessCheckinsRes, sessMatchesRes] = await Promise.all([
        supabase
          .from("session_checkins")
          .select(
            "session_id, player_id, player:profiles ( id, full_name, display_name, avatar_url, skill_rating, email )"
          )
          .in("session_id", sessionIds)
          .eq("status", "checked_in"),
        supabase
          .from("matches")
          .select(
            "id, session_id, status, team_a_score, team_b_score, winning_team, players:match_players ( id, team, player:profiles ( id, full_name, display_name, avatar_url, skill_rating, email ) )"
          )
          .in("session_id", sessionIds)
          .eq("status", "completed"),
      ]);

      const checkinsBySession = new Map<string, unknown[]>();
      for (const c of sessCheckinsRes.data || []) {
        const list = checkinsBySession.get(c.session_id) || [];
        list.push(c);
        checkinsBySession.set(c.session_id, list);
      }

      const matchesBySession = new Map<string, unknown[]>();
      for (const m of sessMatchesRes.data || []) {
        if (!m.session_id) continue;
        const list = matchesBySession.get(m.session_id) || [];
        list.push(m);
        matchesBySession.set(m.session_id, list);
      }

      for (const sid of sessionIds) {
        const board = computeSessionLeaderboard(
          matchesBySession.get(sid) || [],
          checkinsBySession.get(sid) || []
        );
        const me = board.find((p) => p.id === userId);
        if (me && me.rank > 0) {
          placementBySessionId.set(sid, {
            rank: me.rank,
            totalPlayers: board.length,
            tied: me.tied,
          });
        }
      }
    }
  }

  // Group participants by match_id
  const matchPlayersByMatchId = new Map<
    string,
    Array<{ player_id: string; team: string; name: string; avatar_url?: string | null }>
  >();

  for (const mp of allMatchPlayersRes.data || []) {
    const list = matchPlayersByMatchId.get(mp.match_id) || [];
    const prof = profileMap.get(mp.player_id);
    list.push({
      player_id: mp.player_id,
      team: mp.team,
      name: prof?.full_name || prof?.display_name || "Player",
    });
    matchPlayersByMatchId.set(mp.match_id, list);
  }

  const rawResults = uniquePlayerEntries
    .map((pe) => {
      const match = matchMap.get(pe.match_id);
      if (!match || match.status === "abandoned") return null;

      const sessionObj = match.session_id ? sessionMap.get(match.session_id) : null;
      const court = match.court_id ? courtMap.get(match.court_id) : null;
      const courtName = court ? courtNameInSession(court, sessionObj?.description) : removedCourts.get(match.id) ?? "Court";
      if (rankedOnly && !isCountedRankedSession(sessionObj)) return null;
      const sessionTitle = sessionObj?.title || "Open Play Session";
      const sessionStatus = sessionObj?.status || "active";

      const allParticipants = matchPlayersByMatchId.get(pe.match_id) || [];
      const myTeam = pe.team;

      const partners = allParticipants.filter(
        (p) => p.team === myTeam && p.player_id !== userId
      );
      const opponents = allParticipants.filter((p) => p.team !== myTeam);

      const partnerName = partners.length > 0 ? partners.map((p) => p.name).join(", ") : undefined;
      const opponentsName = opponents.length > 0 ? opponents.map((p) => p.name).join(" & ") : "Opponent(s)";

      return {
        id: pe.id,
        team: pe.team,
        created_at: pe.created_at || match.created_at,
        sessionId: match.session_id ?? null,
        sessionTitle,
        sessionStatus,
        sessionPlacement: match.session_id ? placementBySessionId.get(match.session_id) ?? null : null,
        partner: partnerName,
        opponents: opponentsName,
        match: {
          ...match,
          court: { name: courtName },
        },
      };
    })
    .filter(Boolean) as any[];

  // A player can only have at most 1 active LIVE match. Filter out stale orphaned live matches.
  let hasLiveMatch = false;
  const results: any[] = [];
  for (const item of rawResults) {
    if (item.match?.status === "in_progress") {
      if (hasLiveMatch) continue;
      hasLiveMatch = true;
    }
    results.push(item);
  }

  return results.slice(0, limit);
}

export async function getPlayerRatingHistory(userId: string): Promise<PlayerRatingHistory[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("player_ratings_history")
    .select("*")
    .eq("player_id", userId)
    .order("recorded_at", { ascending: true });

  if (error || !data) return [];
  return data as PlayerRatingHistory[];
}
