"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { Match, MatchFormat, WinningTeam } from "@/types";
import { afterLineChange } from "@/features/queue/server/afterLineChange";
import { resolveFinish, type FinishReason } from "@/features/matches/utils/scoring";
import { courtNamesAtTheTime } from "@/features/activity/server/courtNamesAtTheTime";
import { courtNameInSession, parseSessionMetadata } from "@/lib/utils";
import {
  calculateRatingChanges,
  type RatedPlayer,
} from "@/features/rankings/utils/ratingEngine";
import { RATING_RULES } from "@/features/rankings/ratingConfig";
import { gamesPlayedBefore, planResultCorrection } from "@/features/matches/utils/resultCorrection";
import { requireAdminUser } from "@/lib/security/authGuard";
import { gameStateErrorMessage } from "@/features/matches/utils/gameStateErrors";
import { MATCH_COURT } from "@/features/matches/utils/queryShapes";

export async function createMatch(params: {
  sessionId: string;
  courtId: string;
  format?: MatchFormat;
  teamAPlayerIds: string[];
  teamBPlayerIds: string[];
}) {
  const auth = await requireAdminUser();
  if (auth.error) return { error: auth.error };

  const supabase = await createClient();

  // One transaction: checks the court is open and free and that nobody picked is
  // already playing, takes the picked players out of the line, creates the game.
  // The format follows the team size (params.format is no longer needed).
  const { data, error } = await supabase.rpc("start_match", {
    p_session_id: params.sessionId,
    p_court_id: params.courtId,
    p_team_a: params.teamAPlayerIds,
    p_team_b: params.teamBPlayerIds,
    p_from_queue: false,
  });
  if (error) {
    console.error("start_match failed:", error.message);
    return { error: gameStateErrorMessage(undefined) };
  }
  const out = data as { match_id?: string; error?: string } | null;
  if (!out?.match_id) return { error: gameStateErrorMessage(out?.error) };

  revalidatePath("/");
  revalidatePath(`/sessions/${params.sessionId}`);
  revalidatePath("/matches");
  return { success: true, matchId: out.match_id };
}

export async function updateMatchScore(matchId: string, teamAScore: number, teamBScore: number) {
  const auth = await requireAdminUser();
  if (auth.error) return { error: auth.error };

  const supabase = await createClient();

  const { error } = await supabase
    .from("matches")
    .update({
      team_a_score: teamAScore,
      team_b_score: teamBScore,
      updated_at: new Date().toISOString(),
    })
    .eq("id", matchId);

  if (error) return { error: error.message };

  revalidatePath("/");
  revalidatePath("/matches");
  return { success: true };
}

import { checkRateLimit, RATE_LIMIT_CONFIGS } from "@/lib/security/rateLimit";
import { FinalizeMatchSchema } from "@/lib/security/validation";
import { recordSessionEvent, resolveSessionCourtName } from "@/features/activity/server/logEvent";

export async function finalizeMatch(
  matchId: string,
  teamAScore: number,
  teamBScore: number,
  options?: { finishEarly?: boolean; winner?: "A" | "B" | null }
) {
  const finishEarly = options?.finishEarly === true;
  const validation = FinalizeMatchSchema.safeParse({
    matchId,
    teamAScore,
    teamBScore,
    finishEarly,
    winner: options?.winner ?? null,
  });
  if (!validation.success) {
    return { error: validation.error.issues[0]?.message || "That score isn't valid. Check it and try again." };
  }

  // Only admins score games; finish_match enforces the same in the database.
  const auth = await requireAdminUser();
  if (auth.error || !auth.context) return { error: auth.error || "Sign in to save results." };
  const user = { id: auth.context.userId };

  const supabase = await createClient();

  // Rate Limiting on Score Submission
  const rateLimit = checkRateLimit(user.id, "match_finalize", RATE_LIMIT_CONFIGS.MATCH_ACTIONS);
  if (!rateLimit.success) {
    return { error: rateLimit.error };
  }

  // The game and its session (scoring rule; ranked or casual).
  const { data: matchRecord } = await supabase
    .from("matches")
    .select("session_id, court_id, status, sessions:session_id (description, status)")
    .eq("id", matchId)
    .single();

  if (!matchRecord) return { error: "This game could not be found." };

  // A double tap must not record (and re-rate) the same game twice.
  if (matchRecord.status !== "in_progress") {
    return { error: "This game was already saved." };
  }

  // One resolver decides the winner and the saved score for every finish (see resolveFinish).
  const sessionDescription = (matchRecord as { sessions?: { description?: string | null } | null } | null)
    ?.sessions?.description;
  const meta = parseSessionMetadata(sessionDescription);
  const rule = { targetPoints: meta.targetPoints, winByTwo: meta.winByTwo, trackScores: meta.trackScores };
  const resolved = resolveFinish(teamAScore, teamBScore, rule, {
    finishEarly,
    winner: options?.winner ?? null,
  });
  if (!resolved.ok) return { error: resolved.error };
  const winningTeam: WinningTeam = resolved.winner === "A" ? "team_a" : "team_b";

  // Ranked games: rate from each player's rating and game count before this game
  // (finish_match bumps games_played), then save everything at once.
  let ratingChanges: ReturnType<typeof calculateRatingChanges> = [];
  if (meta.isRanked) {
    const rated = await loadRatedTeams(supabase, matchId);
    if ("error" in rated) return { error: rated.error };
    // A ranked game needs a rating change for every player, so both sides must have players.
    if (rated.teamA.length === 0 || rated.teamB.length === 0) {
      return { error: "This game is missing players on one side, so it can't be saved as ranked." };
    }
    ratingChanges = calculateRatingChanges(rated.teamA, rated.teamB, resolved.savedA, resolved.savedB, meta.targetPoints);
  }

  // One transaction: score, winner, court, totals, ratings, history, and the players
  // back in line. It only saves a game that is still in progress, so a double tap
  // can't record it twice.
  const { data: saved, error: saveError } = await supabase.rpc("finish_match", {
    p_match_id: matchId,
    p_team_a_score: resolved.savedA,
    p_team_b_score: resolved.savedB,
    p_winning_team: winningTeam,
    p_ranked: meta.isRanked,
    p_finish_reason: resolved.finishReason,
    p_rating_changes: ratingChanges.map((c) => ({
      player_id: c.playerId,
      old_rating: c.oldRating,
      new_rating: c.newRating,
      change: c.change,
    })),
    p_rules_version: RATING_RULES.version,
    p_min_rating: RATING_RULES.min,
    p_max_rating: RATING_RULES.max,
  });
  if (saveError) {
    console.error("finish_match failed:", saveError.message);
    return { error: "The game couldn't be saved. Nothing was changed; please try again." };
  }
  const savedOutcome = saved as { error?: string } | null;
  if (savedOutcome?.error) return { error: gameStateErrorMessage(savedOutcome.error) };

  recordSessionEvent(async () => {
    const teams = await matchTeams(supabase, matchId);
    return {
      sessionId: matchRecord?.session_id ?? null,
      type: "game_result",
      actorId: user.id,
      actorRole: "admin",
      subjectIds: [...teams.teamA, ...teams.teamB],
      courtId: matchRecord?.court_id ?? null,
      matchId,
      details: {
        courtName: await resolveSessionCourtName(supabase, matchRecord?.session_id, matchRecord?.court_id),
        scoreA: resolved.savedA,
        scoreB: resolved.savedB,
        winner: winningTeam,
        finishReason: resolved.finishReason,
        teamA: teams.teamA,
        teamB: teams.teamB,
      },
    };
  });

  // finish_match already put everyone who just played at the back of the line. The
  // freed court waits for an admin to tap Start; nothing starts by itself.
  const sessionId = matchRecord?.session_id;
  const courtId = matchRecord?.court_id;

  revalidatePath("/matches");
  revalidatePath("/rankings");
  revalidatePath("/profile");
  if (sessionId) await afterLineChange(sessionId, courtId ? [`/courts/${courtId}/monitor`] : []);
  else revalidatePath("/");
  return { success: true } as { success?: boolean; error?: string };
}

export async function getMatchesList(limit = 20) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("matches")
    .select(`
      *,
      ${MATCH_COURT} (name, surface_type, sort_order),
      players:match_players (
        id,
        team,
        player:profiles (
          id,
          full_name,
          display_name,
          skill_rating
        )
      )
    `)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    const [matchesRes, courtsRes] = await Promise.all([
      supabase
        .from("matches")
        .select(`
          *,
          players:match_players (
            id,
            team,
            player:profiles (
              id,
              full_name,
              display_name,
              skill_rating
            )
          )
        `)
        .order("created_at", { ascending: false })
        .limit(limit),
      supabase.from("courts").select("id, name, surface_type"),
    ]);

    if (matchesRes.error || !matchesRes.data) return [];
    const courtMap = new Map((courtsRes.data || []).map((c) => [c.id, c]));
    return matchesRes.data.map((m) => ({
      ...m,
      court: (m.court_id && courtMap.get(m.court_id)) || { name: "Court", surface_type: "Standard Court" },
    }));
  }

  // Show each court under the name its session gave it, as the session page does.
  const sessionIds = [...new Set((data ?? []).map((m) => m.session_id).filter(Boolean))];
  if (sessionIds.length === 0) return data || [];
  const [{ data: sessions }, removedCourts] = await Promise.all([
    supabase.from("sessions").select("id, description").in("id", sessionIds),
    courtNamesAtTheTime(supabase, (data ?? []).filter((m) => !m.court_id).map((m) => m.id)),
  ]);
  const descriptions = new Map((sessions ?? []).map((s) => [s.id, s.description]));
  return (data ?? []).map((m) => {
    // The generated types don't know this embed.
    const court = m.court as unknown as { name: string; surface_type: string | null; sort_order: number | null } | null;
    return court
      ? { ...m, court: { ...court, name: courtNameInSession(court, descriptions.get(m.session_id)) } }
      : { ...m, court: removedCourts.has(m.id) ? { name: removedCourts.get(m.id)! } : null };
  });
}

export const getMatches = getMatchesList;

type RatedTeams = { teamA: RatedPlayer[]; teamB: RatedPlayer[] };

const RATED_LOAD_ERROR = "Couldn't read the players' ratings. Nothing was changed; please try again.";

/** Never defaults a missing rating: a failed or incomplete read is an error, so a real rating can't be overwritten. */
async function loadRatedTeams(
  supabase: Awaited<ReturnType<typeof createClient>>,
  matchId: string
): Promise<RatedTeams | { error: string }> {
  const { data: rows, error: rowsError } = await supabase
    .from("match_players")
    .select("player_id, team")
    .eq("match_id", matchId);
  if (rowsError) {
    console.error("loadRatedTeams (match_players) failed:", rowsError.message);
    return { error: RATED_LOAD_ERROR };
  }
  const teams: RatedTeams = { teamA: [], teamB: [] };
  if (!rows || rows.length === 0) return teams;

  const { data: profiles, error: profilesError } = await supabase
    .from("profiles")
    .select("id, skill_rating, games_played")
    .in("id", rows.map((r) => r.player_id));
  if (profilesError || !profiles) {
    console.error("loadRatedTeams (profiles) failed:", profilesError?.message);
    return { error: RATED_LOAD_ERROR };
  }
  const byId = new Map(profiles.map((p) => [p.id, p]));

  for (const row of rows) {
    const profile = byId.get(row.player_id);
    if (!profile) {
      console.error("loadRatedTeams: no profile for player", row.player_id);
      return { error: RATED_LOAD_ERROR };
    }
    const player: RatedPlayer = {
      id: row.player_id,
      rating: Number(profile.skill_rating),
      gamesPlayed: Number(profile.games_played ?? 0),
    };
    (row.team === "team_a" ? teams.teamA : teams.teamB).push(player);
  }
  return teams;
}

/** Admin fix for a saved game: new score, winner, ratings and wins follow. */
export async function correctMatchResult(matchId: string, scoreA: number, scoreB: number) {
  const auth = await requireAdminUser();
  if (auth.error) return { error: auth.error };

  const validation = FinalizeMatchSchema.safeParse({ matchId, teamAScore: scoreA, teamBScore: scoreB });
  if (!validation.success) {
    return { error: validation.error.issues[0]?.message || "Invalid score." };
  }

  const supabase = await createClient();
  const { data: match } = await supabase
    .from("matches")
    .select("id, session_id, court_id, status, team_a_score, team_b_score, finish_reason, sessions:session_id (description)")
    .eq("id", matchId)
    .single();

  if (!match) return { error: "Game not found." };
  if (match.status !== "completed") return { error: "Only finished games can be corrected." };

  const description = (match as { sessions?: { description?: string | null } | null }).sessions?.description;
  const meta = parseSessionMetadata(description);
  const rule = { targetPoints: meta.targetPoints, winByTwo: meta.winByTwo, trackScores: meta.trackScores };
  const oldScore = { a: Number(match.team_a_score ?? 0), b: Number(match.team_b_score ?? 0) };

  const [rated, { data: historyRows }] = await Promise.all([
    loadRatedTeams(supabase, matchId),
    supabase
      .from("player_ratings_history")
      .select("player_id, old_rating, rating_change, recorded_at")
      .eq("match_id", matchId),
  ]);

  // Rate each player as they were when the game was played: count only the ranked
  // games they had before it, so provisional players keep their faster rate.
  if ("error" in rated) return { error: rated.error };
  const { teamA, teamB } = rated;
  const gamesAfter = new Map<string, number>();
  await Promise.all(
    (historyRows || []).map(async (h) => {
      const { count } = await supabase
        .from("player_ratings_history")
        .select("id", { count: "exact", head: true })
        .eq("player_id", h.player_id)
        .not("match_id", "is", null) // admin edits aren't games
        .gt("recorded_at", h.recorded_at);
      gamesAfter.set(h.player_id, count || 0);
    })
  );
  const asPlayedThen = (team: RatedPlayer[]) =>
    team.map((p) => (gamesAfter.has(p.id) ? { ...p, gamesPlayed: gamesPlayedBefore(p.gamesPlayed, gamesAfter.get(p.id)!) } : p));

  const plan = planResultCorrection({
    rule,
    isRanked: meta.isRanked,
    finishReason: (match.finish_reason as FinishReason | null) ?? "normal",
    oldScore,
    newScore: { a: scoreA, b: scoreB },
    teamA: asPlayedThen(teamA),
    teamB: asPlayedThen(teamB),
    history: (historyRows || []).map((h) => ({
      playerId: h.player_id,
      oldRating: Number(h.old_rating),
      change: Number(h.rating_change),
    })),
  });
  if (plan.error || !plan.winningTeam) return { error: plan.error || "Invalid result." };
  if (plan.unchanged) return { success: true as const };

  // One locked transaction: only applies if the score is still what we read, and
  // ratings/wins move by relative amounts so a game finishing meanwhile isn't lost.
  const { data: result, error } = await supabase.rpc("apply_result_correction", {
    p_match_id: matchId,
    p_expected_a: oldScore.a,
    p_expected_b: oldScore.b,
    p_new_a: scoreA,
    p_new_b: scoreB,
    p_winning_team: plan.winningTeam,
    p_rating_updates: plan.ratingUpdates.map((u) => ({ player_id: u.playerId, delta: u.delta, new_change: u.newChange })),
    p_wins_moves: plan.winsMoves.map((m) => ({ player_id: m.playerId, by: m.by })),
    p_rules_version: RATING_RULES.version,
    p_min_rating: RATING_RULES.min,
    p_max_rating: RATING_RULES.max,
  });
  if (error) {
    return {
      error: error.message.includes("apply_result_correction")
        ? "Result fixes aren't set up yet: apply the apply_result_correction database migration."
        : error.message,
    };
  }
  const outcome = result as { error?: string } | null;
  if (outcome?.error) return { error: outcome.error };

  recordSessionEvent(async () => ({
    sessionId: match.session_id,
    type: "result_corrected",
    actorId: auth.context!.userId,
    actorRole: "admin",
    subjectIds: [...teamA, ...teamB].map((p) => p.id),
    matchId,
    courtId: match.court_id,
    details: {
      courtName: await resolveSessionCourtName(supabase, match.session_id, match.court_id),
      from: oldScore,
      to: { a: scoreA, b: scoreB },
      teamA: teamA.map((p) => p.id),
      teamB: teamB.map((p) => p.id),
    },
  }));

  if (match.session_id) revalidatePath(`/sessions/${match.session_id}`);
  revalidatePath("/");
  revalidatePath("/matches");
  revalidatePath("/rankings");
  revalidatePath("/profile");
  return { success: true as const };
}

async function matchTeams(
  supabase: Awaited<ReturnType<typeof createClient>>,
  matchId: string
): Promise<{ teamA: string[]; teamB: string[] }> {
  const { data } = await supabase.from("match_players").select("player_id, team").eq("match_id", matchId);
  const teamA: string[] = [];
  const teamB: string[] = [];
  for (const row of data || []) {
    (row.team === "team_a" ? teamA : teamB).push(row.player_id);
  }
  return { teamA, teamB };
}
