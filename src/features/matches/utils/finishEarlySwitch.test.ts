import { describe, it, expect, vi } from "vitest";
import { resolveFinish, type ScoringRule } from "./scoring";

vi.mock("./featureFlags", () => ({ FINISH_EARLY_ENABLED: false }));

const winBy2_11: ScoringRule = { targetPoints: 11, winByTwo: true, trackScores: true };

describe("finish game rollout switch", () => {
  it("when off, admin early finish is refused and normal finishes still work", () => {
    expect(resolveFinish(7, 6, winBy2_11, { finishEarly: true, isRanked: false })).toEqual({
      ok: false,
      error: "Finish game is not turned on.",
    });
    expect(resolveFinish(11, 9, winBy2_11, { finishEarly: false, isRanked: false })).toMatchObject({
      ok: true,
      winner: "A",
    });
  });
});
