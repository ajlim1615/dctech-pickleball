import { TYPED_SCORE_MAX } from "@/features/matches/utils/scoring";

/**
 * A score typed by an admin: a whole number from 0 to TYPED_SCORE_MAX.
 * Returns null for anything else (blank, decimals, negatives, letters, above the cap).
 */
export function parseTypedScore(input: string): number | null {
  const trimmed = input.trim();
  if (!/^\d{1,3}$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return value <= TYPED_SCORE_MAX ? value : null;
}
