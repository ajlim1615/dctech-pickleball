import { describe, expect, it } from "vitest";
import { onCourtPlayerIds, queueChangeAffectsCourts } from "./courtRefresh";
import type { ActiveCourtView } from "@/types";

const court = (playerIds: string[] | null) =>
  ({
    id: "c1",
    current_match: playerIds ? { players: playerIds.map((player_id) => ({ player_id })) } : null,
  }) as unknown as ActiveCourtView;

describe("onCourtPlayerIds", () => {
  it("collects the players of every live game", () => {
    expect([...onCourtPlayerIds([court(["a", "b"]), court(null), court(["c"])])].sort()).toEqual(["a", "b", "c"]);
  });
});

describe("queueChangeAffectsCourts", () => {
  const shown = new Set(["alpha", "bravo"]);

  it("refreshes when someone goes onto a court (swapped in on another device)", () => {
    expect(queueChangeAffectsCourts({ player_id: "echo", status: "playing" }, shown)).toBe(true);
  });

  it("refreshes when a player shown on a court changes (swapped out or removed)", () => {
    expect(queueChangeAffectsCourts({ player_id: "alpha", status: "waiting" }, shown)).toBe(true);
  });

  it("ignores line changes for players who aren't on a court", () => {
    expect(queueChangeAffectsCourts({ player_id: "foxtrot", status: "waiting" }, shown)).toBe(false);
  });

  it("ignores rows without a player", () => {
    expect(queueChangeAffectsCourts(null, shown)).toBe(false);
  });
});
