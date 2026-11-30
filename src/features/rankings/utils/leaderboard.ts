import type { Profile } from "@/types";
import { RATING_RULES, type RatingRules } from "../ratingConfig";
import { computeWinStreak, normalizeRecentForm, type MatchOutcome } from "./form";
import { getLeaderboardModeConfig, type LeaderboardMode } from "./leaderboardModes";

export type { LeaderboardMode, MatchOutcome };

export interface PlayerTotals {
  player_id: string;
  games: number;
  wins: number;
  losses: number;
  points_for: number;
  points_against: number;
}

export type LeaderboardProfile = Pick<
  Profile,
  "id" | "email" | "full_name" | "display_name" | "avatar_url" | "skill_rating" | "role" | "is_active" | "employee_no"
> &
  Partial<Pick<Profile, "is_guest">>;

export interface RankedPlayer extends LeaderboardProfile {
  /**
   * For qualified players, a shared ("competition") rank: players level on the mode's
   * standing criteria share a number, and the next one skips (1, 2, 2, 4). Null for
   * players who have not yet met the qualification threshold.
   */
  rank: number | null;
  /** Shares their rank with at least one other player. */
  tied: boolean;
  games_played: number;
  games_won: number;
  games_lost: number;
  point_diff: number;
  win_rate: number;
  qualified: boolean;
  gamesToQualify: number;
  /** Up to last 5 ranked match outcomes ordered oldest -> newest. */
  recent_form: MatchOutcome[];
  /** Current consecutive ranked wins (0 if latest match was not a win). */
  win_streak: number;
}

const nameOf = (p: LeaderboardProfile) => (p.full_name || p.display_name || "").toLowerCase();

export function buildLeaderboard(
  profiles: LeaderboardProfile[],
  totals: PlayerTotals[],
  rules: RatingRules = RATING_RULES,
  mode: LeaderboardMode = "all_time",
  recentFormByPlayer?: ReadonlyMap<string, readonly string[]>,
): RankedPlayer[] {
  const config = getLeaderboardModeConfig(mode);
  const minGames = config.qualifyGames(rules);
  const byPlayer = new Map(totals.map((t) => [t.player_id, t]));

  const players: RankedPlayer[] = profiles
    .map((profile) => {
      const t = byPlayer.get(profile.id);
      const games = Number(t?.games ?? 0);
      const wins = Number(t?.wins ?? 0);
      const losses = Number(t?.losses ?? 0);
      const pointDiff = Number(t?.points_for ?? 0) - Number(t?.points_against ?? 0);
      const qualified = games >= minGames;
      const rawForm = recentFormByPlayer?.get(profile.id);
      return {
        ...profile,
        skill_rating: Number(profile.skill_rating ?? rules.start),
        games_played: games,
        games_won: wins,
        games_lost: losses,
        point_diff: pointDiff,
        win_rate: games > 0 ? Math.round((wins / games) * 100) : 0,
        qualified,
        gamesToQualify: Math.max(0, minGames - games),
        rank: null,
        tied: false,
        recent_form: normalizeRecentForm(rawForm, 5),
        win_streak: computeWinStreak(rawForm),
      };
    })
    .filter((p) => config.includeZeroGames || p.games_played > 0);

  const standing = config.compareStanding;

  const sorted = players
    .filter((p) => p.qualified)
    .sort((a, b) => standing(a, b) || nameOf(a).localeCompare(nameOf(b)));

  const ranked = sorted.map((p, i) => {
    let first = i;
    while (first > 0 && standing(sorted[first - 1], p) === 0) first--;
    const tied =
      (i > 0 && standing(sorted[i - 1], p) === 0) ||
      (i < sorted.length - 1 && standing(sorted[i + 1], p) === 0);
    return { ...p, rank: first + 1, tied };
  });

  const unranked = players
    .filter((p) => !p.qualified)
    .sort((a, b) => b.games_played - a.games_played || nameOf(a).localeCompare(nameOf(b)));

  return [...ranked, ...unranked];
}
