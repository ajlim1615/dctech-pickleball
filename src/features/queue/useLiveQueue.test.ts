import { describe, expect, it } from "vitest";
import { shouldApplyReload } from "./hooks/useLiveQueue";

const base = { seq: 2, latestSeq: 2, cancelled: false, eventsAtStart: 5, eventsNow: 5 };

describe("shouldApplyReload", () => {
  it("applies a reload nothing interrupted", () => {
    expect(shouldApplyReload(base)).toBe(true);
  });
  it("drops a reload when a realtime event was applied while it was in flight", () => {
    expect(shouldApplyReload({ ...base, eventsNow: 6 })).toBe(false);
  });
  it("drops a reload when a newer one started", () => {
    expect(shouldApplyReload({ ...base, latestSeq: 3 })).toBe(false);
  });
  it("drops a reload after cleanup", () => {
    expect(shouldApplyReload({ ...base, cancelled: true })).toBe(false);
  });
});
