import { resolveFinish, type FinishReason, type ScoringRule, type ScoringTeam } from "@/features/matches/utils/scoring";
import { correctionDeltas, type RatedPlayer } from "@/features/rankings/utils/ratingEngine";

export interface ResultCorrectionInput {
  rule: ScoringRule;
  isRanked: boolean;
  /** How the game was finished. Early finishes skip the point rule when corrected. */
  finishReason?: FinishReason;
  oldScore: { a: number; b: number };
  newScore: { a: number; b: number };
  teamA: RatedPlayer[];
  teamB: RatedPlayer[];
  /** This game's rating-history rows: each player's rating before it and the change it applied. */
  history: { playerId: string; oldRating: number; change: number }[];
}

export interface ResultCorrectionPlan {
  error?: string;
  /** The new score is the stored score: nothing to write. */
  unchanged?: boolean;
  winningTeam?: "team_a" | "team_b";
  ratingUpdates: { playerId: string; delta: number; newChange: number }[];
  winsMoves: { playerId: string; by: 1 | -1 }[];
}

/**
 * Works out what correcting a saved game changes. Pure, so the server action only
 * has to load the rows and write the result.
 */
export function planResultCorrection(input: ResultCorrectionInput): ResultCorrectionPlan {
  const { rule, isRanked, oldScore, newScore, teamA, teamB, history } = input;
  // Same resolver as the original finish, so a correction follows the rule the game was saved under.
  const resolved =
    input.finishReason === "admin_early"
      ? resolveFinish(newScore.a, newScore.b, rule, {
          finishEarly: true,
          isRanked,
          winner: winLossWinner(newScore, rule),
        })
      : resolveFinish(newScore.a, newScore.b, rule, { finishEarly: false, isRanked });
  if (!resolved.ok) return { error: resolved.error, ratingUpdates: [], winsMoves: [] };
  const newWinner = resolved.winner;
  const winningTeam = newWinner === "A" ? "team_a" : "team_b";
  if (newScore.a === oldScore.a && newScore.b === oldScore.b) {
    return { unchanged: true, winningTeam, ratingUpdates: [], winsMoves: [] };
  }
  if (!isRanked) return { winningTeam, ratingUpdates: [], winsMoves: [] };

  // Ratings: recompute from each player's rating before this game. Games saved before
  // ratings existed have no history rows, so their ratings are left alone.
  let ratingUpdates: ResultCorrectionPlan["ratingUpdates"] = [];
  if (history.length > 0) {
    const before = new Map(history.map((h) => [h.playerId, h.oldRating]));
    const withBefore = (team: RatedPlayer[]) =>
      team.map((p) => ({ ...p, rating: before.get(p.id) ?? p.rating }));
    const oldChanges = Object.fromEntries(history.map((h) => [h.playerId, h.change]));
    ratingUpdates = correctionDeltas(withBefore(teamA), withBefore(teamB), newScore.a, newScore.b, rule.targetPoints, oldChanges);
  }

  // Wins only move when the winner flips.
  const oldWinnerIsA = oldScore.a > oldScore.b;
  const winsMoves: ResultCorrectionPlan["winsMoves"] =
    oldWinnerIsA === (newWinner === "A")
      ? []
      : [
          ...(oldWinnerIsA ? teamA : teamB).map((p) => ({ playerId: p.id, by: -1 as const })),
          ...(oldWinnerIsA ? teamB : teamA).map((p) => ({ playerId: p.id, by: 1 as const })),
        ];

  return { winningTeam, ratingUpdates, winsMoves };
}

/** Win/loss sessions save 1–0 or 0–1; the winner is the side with the 1. */
function winLossWinner(score: { a: number; b: number }, rule: ScoringRule): ScoringTeam | null {
  if (rule.trackScores !== false) return null;
  if (score.a === 1 && score.b === 0) return "A";
  if (score.a === 0 && score.b === 1) return "B";
  return null;
}

/**
 * How many ranked games a player had before a given game: today's total minus the
 * games recorded after it, minus the game itself. Rates provisional players correctly.
 */
export function gamesPlayedBefore(currentGamesPlayed: number, gamesAfter: number): number {
  return Math.max(0, currentGamesPlayed - gamesAfter - 1);
}
