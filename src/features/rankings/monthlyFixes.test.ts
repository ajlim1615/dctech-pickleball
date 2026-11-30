import { describe, it, expect } from "vitest";
import { getLeaderboardModeConfig, type LeaderboardMode } from "@/features/rankings/utils/leaderboardModes";
import { isCountedRankedSession } from "@/features/players/utils/sessionHistory";
import { mergeSelectableMonths } from "@/features/rankings/utils/months";
import { isGuestProfile } from "@/features/admin/utils/playerDirectory";
import type { LeaderboardProfile } from "@/features/rankings/utils/leaderboard";

describe("final review fixes", () => {
  it("falls back to all_time when getLeaderboardModeConfig receives an invalid runtime mode", () => {
    const cfg = getLeaderboardModeConfig("invalid_mode" as LeaderboardMode);
    expect(cfg).toBeDefined();
    expect(cfg.mode).toBe("all_time");
  });

  it("includes an empty past selectedMonth in selectable months sorted descending", () => {
    expect(mergeSelectableMonths(["2026-11", "2026-10"], "2025-01", "2026-11")).toEqual([
      "2026-11",
      "2026-10",
      "2025-01",
    ]);
  });

  it("counts only active/completed sessions without [ranked:false] in rankedOnly mode", () => {
    expect(isCountedRankedSession({ status: "completed", description: "Friday Open Play" })).toBe(true);
    expect(isCountedRankedSession({ status: "active", description: null })).toBe(true);
    expect(isCountedRankedSession({ status: "completed", description: "Fun night [ranked:false]" })).toBe(false);
    expect(isCountedRankedSession({ status: "cancelled", description: "Rained out" })).toBe(false);
    expect(isCountedRankedSession({ status: "draft", description: null })).toBe(false);
  });

  it("keeps unregistered employees with is_guest=false on LeaderboardProfile", () => {
    const employee: LeaderboardProfile = {
      id: "emp-1",
      email: "guest_12345@dctechmicro.local",
      full_name: "Employee Without Email",
      display_name: "Emp",
      avatar_url: null,
      skill_rating: 2.5,
      role: "player",
      is_active: true,
      employee_no: 12345,
      is_guest: false,
    };
    expect(isGuestProfile(employee)).toBe(false);
  });
});
