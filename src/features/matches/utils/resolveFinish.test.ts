import { describe, it, expect, vi } from "vitest";
import { resolveFinish, TYPED_SCORE_MAX, type ScoringRule } from "./scoring";

// These tests cover the finish logic itself; the rollout switch has its own test file.
vi.mock("./featureFlags", () => ({ FINISH_EARLY_ENABLED: true }));

const winBy2_11: ScoringRule = { targetPoints: 11, winByTwo: true, trackScores: true };
const firstTo11: ScoringRule = { targetPoints: 11, winByTwo: false, trackScores: true };
const winLoss: ScoringRule = { targetPoints: 11, winByTwo: true, trackScores: false };

const early = { finishEarly: true, isRanked: false } as const;
const normal = { finishEarly: false, isRanked: false } as const;

describe("resolveFinish: normal finish (unchanged point rule)", () => {
  it("saves a deuce finish past the target, e.g. 16–14, so typed-score caps never block it", () => {
    const r = resolveFinish(16, 14, winBy2_11, normal);
    expect(r).toMatchObject({ ok: true, winner: "A", savedA: 16, savedB: 14, finishReason: "normal" });
  });

  it("rejects an unfinished score with the existing message", () => {
    const r = resolveFinish(7, 6, winBy2_11, normal);
    expect(r).toEqual({
      ok: false,
      error: "7-6 is not a finished game. This session plays to 11, win by 2.",
    });
  });

  it("first-to-11 finishes exactly at the target", () => {
    expect(resolveFinish(11, 9, firstTo11, normal)).toMatchObject({ ok: true, winner: "A" });
    expect(resolveFinish(11, 10, firstTo11, normal)).toMatchObject({ ok: true, winner: "A" });
    expect(resolveFinish(12, 10, firstTo11, normal)).toMatchObject({ ok: false });
  });
});

describe("resolveFinish: early finish on a points session", () => {
  it("higher score wins and the typed score is what gets saved", () => {
    expect(resolveFinish(7, 6, winBy2_11, early)).toMatchObject({
      ok: true,
      winner: "A",
      savedA: 7,
      savedB: 6,
      finishReason: "admin_early",
    });
    expect(resolveFinish(3, 9, winBy2_11, early)).toMatchObject({ ok: true, winner: "B", savedA: 3, savedB: 9 });
  });

  it("rejects a tie", () => {
    expect(resolveFinish(6, 6, winBy2_11, early)).toEqual({
      ok: false,
      error: "Scores are tied. Change the score before finishing.",
    });
  });

  it("caps typed scores at TYPED_SCORE_MAX (15)", () => {
    expect(TYPED_SCORE_MAX).toBe(15);
    expect(resolveFinish(15, 5, winBy2_11, early)).toMatchObject({ ok: true });
    expect(resolveFinish(16, 5, winBy2_11, early)).toEqual({ ok: false, error: "Scores can be at most 15." });
  });

  it("rejects negative and non-integer scores", () => {
    expect(resolveFinish(-1, 3, winBy2_11, early)).toMatchObject({ ok: false });
    expect(resolveFinish(7.5, 3, winBy2_11, early)).toMatchObject({ ok: false });
  });

  it("rejects 1–0 and 0–1 in a points session (those mean win/loss elsewhere)", () => {
    expect(resolveFinish(1, 0, winBy2_11, early)).toMatchObject({ ok: false });
    expect(resolveFinish(0, 1, winBy2_11, early)).toMatchObject({ ok: false });
  });

  it("works for a 6-point speed game", () => {
    const speed: ScoringRule = { targetPoints: 6, winByTwo: false, trackScores: true };
    expect(resolveFinish(5, 3, speed, early)).toMatchObject({ ok: true, winner: "A", savedA: 5, savedB: 3 });
  });
});

describe("resolveFinish: early finish rules", () => {
  it("is not available on ranked sessions", () => {
    expect(resolveFinish(7, 6, winBy2_11, { finishEarly: true, isRanked: true })).toEqual({
      ok: false,
      error: "Finish game is not available on ranked sessions.",
    });
  });

  it("win/loss session: the chosen team wins and the saved score is the win/loss result", () => {
    expect(resolveFinish(0, 0, winLoss, { finishEarly: true, isRanked: false, winner: "B" })).toMatchObject({
      ok: true,
      winner: "B",
      savedA: 0,
      savedB: 1,
      finishReason: "admin_early",
    });
  });

  it("win/loss session: needs a winner", () => {
    expect(resolveFinish(0, 0, winLoss, early)).toEqual({ ok: false, error: "Pick the team that won." });
  });
});
