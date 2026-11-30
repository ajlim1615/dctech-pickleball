export type MatchOutcome = "W" | "L" | "T";

/** Minimum consecutive wins to highlight a player as being on a hot streak. */
export const HOT_STREAK_MIN = 3;

function isMatchOutcome(value: string): value is MatchOutcome {
  return value === "W" || value === "L" || value === "T";
}

/**
 * Counts consecutive leading wins from a newest-first array of match outcomes
 * (e.g. ['W', 'W', 'W', 'L'] -> 3).
 */
export function computeWinStreak(resultsNewestFirst: readonly string[] | null | undefined): number {
  if (!resultsNewestFirst || resultsNewestFirst.length === 0) return 0;
  let streak = 0;
  for (const outcome of resultsNewestFirst) {
    if (outcome === "W") streak += 1;
    else break;
  }
  return streak;
}

/**
 * Returns up to `max` valid outcomes ordered oldest-to-newest for left-to-right display.
 */
export function normalizeRecentForm(
  resultsNewestFirst: readonly string[] | null | undefined,
  max: number = 5,
): MatchOutcome[] {
  if (!resultsNewestFirst || resultsNewestFirst.length === 0 || max <= 0) return [];
  const valid = resultsNewestFirst.filter(isMatchOutcome).slice(0, max);
  return valid.reverse();
}
