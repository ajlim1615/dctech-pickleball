"use server";

import { createClient } from "@/lib/supabase/server";
import { isGuestProfile } from "@/features/admin/utils/playerDirectory";
import { buildLeaderboard, type LeaderboardMode, type RankedPlayer } from "../utils/leaderboard";
import { buildMonthlyChampions, type MonthlyChampionEntry } from "../utils/champions";
import {
  buildAvailableMonths,
  currentPhtMonthKey,
  monthRangePht,
  resolveMonthKey,
} from "../utils/months";

export type { RankedPlayer, LeaderboardMode, MonthlyChampionEntry };

export async function getLeaderboard(options?: {
  since?: string;
  until?: string;
  mode?: LeaderboardMode;
}): Promise<RankedPlayer[]> {
  const supabase = await createClient();
  const mode: LeaderboardMode = options?.mode === "monthly" ? "monthly" : "all_time";

  // Totals come from the database: only completed matches in active/completed,
  // non-[ranked:false] sessions count (see ranked_completed_matches / leaderboard_stats_range).
  // All-time lists active employees only; monthly views include any non-guest player who
  // played in that month so past-month archives stay accurate if someone is later deactivated.
  let profilesQuery = supabase
    .from("profiles")
    .select("id, email, full_name, display_name, avatar_url, skill_rating, role, is_active, employee_no, is_guest")
    .neq("email", "admin@dctechmicro.com");

  if (mode === "all_time") {
    profilesQuery = profilesQuery.eq("is_active", true);
  }

  const [profilesRes, totalsRes, formRes] = await Promise.all([
    profilesQuery,
    supabase.rpc("leaderboard_stats_range", {
      p_since: options?.since ?? null,
      p_until: options?.until ?? null,
    }),
    supabase.rpc("leaderboard_recent_form", {
      p_since: options?.since ?? null,
      p_until: options?.until ?? null,
      p_limit: 10,
    }),
  ]);

  if (profilesRes.error || !profilesRes.data) {
    console.error("getLeaderboard: failed to load profiles", profilesRes.error);
    return [];
  }
  if (totalsRes.error || !totalsRes.data) {
    // Without totals every player would look brand new; fail loudly instead.
    console.error("getLeaderboard: leaderboard_stats_range rpc failed", totalsRes.error);
    return [];
  }

  const formByPlayer = new Map<string, readonly string[]>();
  if (formRes.error) {
    console.error("getLeaderboard: leaderboard_recent_form rpc failed", formRes.error);
  } else if (formRes.data) {
    for (const row of formRes.data) {
      if (row.player_id && Array.isArray(row.results)) {
        formByPlayer.set(row.player_id, row.results);
      }
    }
  }

  const employeesOnly = profilesRes.data.filter((p) => !isGuestProfile(p));
  return buildLeaderboard(employeesOnly, totalsRes.data, undefined, mode, formByPlayer);
}

export async function getMonthlyLeaderboard(monthKey?: string): Promise<{
  month: string;
  rankings: RankedPlayer[];
}> {
  const month = resolveMonthKey(monthKey, currentPhtMonthKey());
  const range = monthRangePht(month);
  if (!range) {
    return { month, rankings: [] };
  }
  const rankings = await getLeaderboard({
    since: range.since,
    until: range.until,
    mode: "monthly",
  });
  return { month, rankings };
}

export async function getAvailableRankingMonths(): Promise<string[]> {
  const supabase = await createClient();
  const currentMonth = currentPhtMonthKey();

  const { data, error } = await supabase.rpc("leaderboard_months");
  if (error || !data) {
    console.error("getAvailableRankingMonths: leaderboard_months rpc failed", error);
    return [currentMonth];
  }

  const dbMonths = data.map((row) => row.month).filter((m): m is string => typeof m === "string");
  return buildAvailableMonths(dbMonths, currentMonth);
}

export async function getMonthlyChampions(): Promise<MonthlyChampionEntry[]> {
  const supabase = await createClient();
  const currentMonth = currentPhtMonthKey();

  const [profilesRes, statsRes] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, email, full_name, display_name, avatar_url, skill_rating, role, is_active, employee_no, is_guest")
      .neq("email", "admin@dctechmicro.com"),
    supabase.rpc("leaderboard_monthly_stats"),
  ]);

  if (profilesRes.error || !profilesRes.data || statsRes.error || !statsRes.data) {
    if (profilesRes.error) console.error("getMonthlyChampions: profiles error", profilesRes.error);
    if (statsRes.error) console.error("getMonthlyChampions: rpc error", statsRes.error);
    return [];
  }

  const employeesOnly = profilesRes.data.filter((p) => !isGuestProfile(p));
  return buildMonthlyChampions(employeesOnly, statsRes.data, currentMonth);
}
