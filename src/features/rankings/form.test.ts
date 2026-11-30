import { describe, it, expect } from "vitest";
import { computeWinStreak, normalizeRecentForm } from "@/features/rankings/utils/form";

describe("rankings form & win streak utils", () => {
  it("computes consecutive leading wins from newest-first outcomes", () => {
    expect(computeWinStreak(["W", "W", "W", "L", "W"])).toBe(3);
    expect(computeWinStreak(["W", "W", "W", "W", "W"])).toBe(5);
    expect(computeWinStreak(["L", "W", "W", "W"])).toBe(0);
    expect(computeWinStreak(["T", "W", "W"])).toBe(0);
    expect(computeWinStreak([])).toBe(0);
  });

  it("normalizes recent outcomes to oldest-first, capped at max, ignoring invalid values", () => {
    // Newest first: W, W, L, T, W -> oldest-first display: W, T, L, W, W
    expect(normalizeRecentForm(["W", "W", "L", "T", "W"])).toEqual(["W", "T", "L", "W", "W"]);
    expect(normalizeRecentForm(["W", "L", "W", "L", "W", "W"], 5)).toEqual(["W", "L", "W", "L", "W"]);
    expect(normalizeRecentForm(["W", "bad", "L"])).toEqual(["L", "W"]);
    expect(normalizeRecentForm(undefined)).toEqual([]);
  });
});
