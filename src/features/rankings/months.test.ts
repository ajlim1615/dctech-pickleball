import { describe, it, expect } from "vitest";
import {
  isValidMonthKey,
  currentPhtMonthKey,
  monthRangePht,
  formatMonthLabel,
  buildAvailableMonths,
  resolveMonthKey,
} from "@/features/rankings/utils/months";

describe("months utils (Asia/Manila)", () => {
  it("validates YYYY-MM month keys", () => {
    expect(isValidMonthKey("2026-11")).toBe(true);
    expect(isValidMonthKey("2026-01")).toBe(true);
    expect(isValidMonthKey("2026-13")).toBe(false);
    expect(isValidMonthKey("2026-00")).toBe(false);
    expect(isValidMonthKey("abc")).toBe(false);
    expect(isValidMonthKey(null)).toBe(false);
  });

  it("computes current month in Asia/Manila across UTC month boundaries", () => {
    // 2026-10-31 16:15 UTC is 2026-11-01 00:15 PHT
    expect(currentPhtMonthKey(new Date("2026-10-31T16:15:00Z"))).toBe("2026-11");
    // 2026-10-31 15:59 UTC is 2026-10-31 23:59 PHT
    expect(currentPhtMonthKey(new Date("2026-10-31T15:59:00Z"))).toBe("2026-10");
  });

  it("returns half-open PHT month ranges and handles December rollover", () => {
    expect(monthRangePht("2026-11")).toEqual({
      since: "2026-11-01T00:00:00+08:00",
      until: "2026-12-01T00:00:00+08:00",
    });
    expect(monthRangePht("2026-12")).toEqual({
      since: "2026-12-01T00:00:00+08:00",
      until: "2027-01-01T00:00:00+08:00",
    });
    expect(monthRangePht("2026-13")).toBeNull();
  });

  it("formats readable month labels", () => {
    expect(formatMonthLabel("2026-11")).toBe("November 2026");
    expect(formatMonthLabel("2027-01")).toBe("January 2027");
  });

  it("merges, deduplicates, drops future/invalid months, and sorts descending", () => {
    expect(buildAvailableMonths(["2026-09", "2026-11", "2026-10", "2027-01", "bad"], "2026-11")).toEqual([
      "2026-11",
      "2026-10",
      "2026-09",
    ]);
    expect(buildAvailableMonths([], "2026-11")).toEqual(["2026-11"]);
  });

  it("falls back to currentMonth for invalid or future requested months", () => {
    expect(resolveMonthKey("2026-10", "2026-11")).toBe("2026-10");
    expect(resolveMonthKey("2026-12", "2026-11")).toBe("2026-11");
    expect(resolveMonthKey("2099-13", "2026-11")).toBe("2026-11");
    expect(resolveMonthKey(undefined, "2026-11")).toBe("2026-11");
  });
});
