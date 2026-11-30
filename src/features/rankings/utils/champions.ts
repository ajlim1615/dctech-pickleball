import { RATING_RULES, type RatingRules } from "../ratingConfig";
import { buildLeaderboard, type LeaderboardProfile, type PlayerTotals, type RankedPlayer } from "./leaderboard";
import { isValidMonthKey } from "./months";

export interface MonthlyPlayerRow extends PlayerTotals {
  month: string;
}

export interface MonthlyChampionEntry {
  month: string;
  winners: RankedPlayer[];
}

/**
 * Computes the #1 champion(s) for every completed past month (< currentMonth),
 * reusing `buildLeaderboard(..., "monthly")` so monthly champion rules never drift.
 */
export function buildMonthlyChampions(
  profiles: LeaderboardProfile[],
  rows: MonthlyPlayerRow[],
  currentMonth: string,
  rules: RatingRules = RATING_RULES,
): MonthlyChampionEntry[] {
  const byMonth = new Map<string, PlayerTotals[]>();

  for (const row of rows) {
    if (!isValidMonthKey(row.month)) continue;
    if (isValidMonthKey(currentMonth) && row.month >= currentMonth) continue;
    const list = byMonth.get(row.month) ?? [];
    list.push(row);
    byMonth.set(row.month, list);
  }

  const monthsDesc = Array.from(byMonth.keys()).sort((a, b) => (b < a ? -1 : b > a ? 1 : 0));
  const champions: MonthlyChampionEntry[] = [];

  for (const month of monthsDesc) {
    const totals = byMonth.get(month) ?? [];
    const board = buildLeaderboard(profiles, totals, rules, "monthly");
    const winners = board.filter((p) => p.rank === 1);
    if (winners.length > 0) {
      champions.push({ month, winners });
    }
  }

  return champions;
}
