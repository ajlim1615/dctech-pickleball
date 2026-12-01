import { describe, it, expect } from "vitest";
import type { UpNextCard } from "@/features/queue/upNext/types";
import {
  canSaveResult,
  canSendCard,
  cardForFreeCourt,
  chooseSlotsReducer,
  extractTeamPlayers,
  selectCourtReplacement,
} from "./courtRules";

const card = (id: string, over: Partial<UpNextCard> = {}): UpNextCard => ({
  id,
  position: 1,
  perSide: 2,
  targetCourtId: null,
  isAuto: true,
  teamA: ["a1", "a2"],
  teamB: ["b1", "b2"],
  names: {},
  ...over,
});

describe("cardForFreeCourt", () => {
  it("bound card shows only on its court", () => {
    const cards = [card("k1", { targetCourtId: "c2" })];
    expect(cardForFreeCourt("c1", ["c1", "c2"], cards)).toBeNull();
    expect(cardForFreeCourt("c2", ["c1", "c2"], cards)?.id).toBe("k1");
  });

  it("unbound cards spread across free courts in order", () => {
    const cards = [card("u1"), card("u2", { position: 2 })];
    expect(cardForFreeCourt("c1", ["c1", "c3"], cards)?.id).toBe("u1");
    expect(cardForFreeCourt("c3", ["c1", "c3"], cards)?.id).toBe("u2");
  });

  it("a court with its own bound card doesn't use up an unbound one", () => {
    const cards = [card("k1", { targetCourtId: "c1" }), card("u1", { position: 2 })];
    expect(cardForFreeCourt("c1", ["c1", "c2"], cards)?.id).toBe("k1");
    expect(cardForFreeCourt("c2", ["c1", "c2"], cards)?.id).toBe("u1");
  });

  it("no card when none left", () => {
    expect(cardForFreeCourt("c2", ["c1", "c2"], [card("u1")])).toBeNull();
  });
});

describe("canSaveResult", () => {
  it("false with 2 v 1", () => {
    expect(canSaveResult(["a", "b"], ["c"], 2)).toBe(false);
  });
  it("true when both sides are full", () => {
    expect(canSaveResult(["a", "b"], ["c", "d"], 2)).toBe(true);
    expect(canSaveResult(["a"], ["c"], 1)).toBe(true);
  });
});

describe("canSendCard", () => {
  it("false when the card is not full", () => {
    expect(canSendCard(card("u", { teamB: ["b1"] }), ["c1"])).toBe(false);
  });
  it("false when bound court busy", () => {
    expect(canSendCard(card("k", { targetCourtId: "c2" }), ["c1"])).toBe(false);
  });
  it("true for a full unbound card with any free court", () => {
    expect(canSendCard(card("u"), ["c3"])).toBe(true);
  });
});

describe("chooseSlotsReducer", () => {
  const empty = { teamA: [] as string[], teamB: [] as string[], active: "team_a" as const, perSide: 2 as const };

  it("fills A then B", () => {
    let s = chooseSlotsReducer(empty, { type: "pick", playerId: "p1" });
    s = chooseSlotsReducer(s, { type: "pick", playerId: "p2" });
    expect(s).toMatchObject({ teamA: ["p1", "p2"], active: "team_b" });
    s = chooseSlotsReducer(s, { type: "pick", playerId: "p3" });
    expect(s.teamB).toEqual(["p3"]);
  });

  it("clear reactivates that team", () => {
    const full = { ...empty, teamA: ["p1", "p2"], teamB: ["p3"], active: "team_b" as const };
    const s = chooseSlotsReducer(full, { type: "clear", playerId: "p1" });
    expect(s).toMatchObject({ teamA: ["p2"], active: "team_a" });
  });

  it("ignores picks when full", () => {
    const full = { ...empty, teamA: ["p1", "p2"], teamB: ["p3", "p4"], active: "team_b" as const };
    expect(chooseSlotsReducer(full, { type: "pick", playerId: "p5" })).toEqual(full);
  });

  it("ignores a player already picked", () => {
    const s = { ...empty, teamA: ["p1"] };
    expect(chooseSlotsReducer(s, { type: "pick", playerId: "p1" })).toEqual(s);
  });
});

describe("cardForFreeCourt skips incomplete cards", () => {
  it("an incomplete hand-edited card doesn't block the full ones behind it", () => {
    const cards = [card("half", { isAuto: false, teamB: ["b1"] }), card("full", { position: 2 })];
    expect(cardForFreeCourt("c1", ["c1"], cards)?.id).toBe("full");
  });
});

describe("extractTeamPlayers", () => {
  it("preserves original slot order by (created_at, id) even when Postgres returns updated rows last", () => {
    const alice = { id: "p-alice", full_name: "Alice" } as never;
    const bob = { id: "p-bob", full_name: "Bob" } as never;
    const charlie = { id: "p-charlie", full_name: "Charlie" } as never;

    const before = extractTeamPlayers(
      [
        { id: "row-1", created_at: "2026-12-01T01:00:00Z", team: "team_a", player: alice },
        { id: "row-2", created_at: "2026-12-01T01:00:01Z", team: "team_a", player: bob },
      ],
      "team_a"
    );
    expect(before.map((p) => p.id)).toEqual(["p-alice", "p-bob"]);

    // After UPDATE match_players SET player_id = charlie WHERE id = 'row-1', Postgres heap order puts row-1 after row-2.
    const after = extractTeamPlayers(
      [
        { id: "row-2", created_at: "2026-12-01T01:00:01Z", team: "team_a", player: bob },
        { id: "row-1", created_at: "2026-12-01T01:00:00Z", team: "team_a", player: charlie },
      ],
      "team_a"
    );
    expect(after.map((p) => p.id)).toEqual(["p-charlie", "p-bob"]);
  });

  it("falls back to row id when created_at is absent", () => {
    const bob = { id: "p-bob", full_name: "Bob" } as never;
    const charlie = { id: "p-charlie", full_name: "Charlie" } as never;
    const result = extractTeamPlayers(
      [
        { id: "row-2", team: "team_b", player: bob },
        { id: "row-1", team: "team_b", player: charlie },
      ],
      "team_b"
    );
    expect(result.map((p) => p.id)).toEqual(["p-charlie", "p-bob"]);
  });
});

describe("selectCourtReplacement", () => {
  it("sorts waiting entries by joinedAt ascending before picking in fifo mode", () => {
    const picked = selectCourtReplacement({
      style: "fifo",
      roster: [
        { playerId: "a1", team: "team_a", rating: 3.5 },
        { playerId: "a2", team: "team_a", rating: 3.5 },
        { playerId: "b1", team: "team_b", rating: 3.5 },
        { playerId: "b2", team: "team_b", rating: 3.5 },
      ],
      waiting: [
        { playerId: "later", rating: 3.5, pairId: null, joinedAt: "2026-12-01T01:05:00Z" },
        { playerId: "earlier", rating: 3.5, pairId: null, joinedAt: "2026-12-01T01:01:00Z" },
      ],
      inCards: new Set(),
      missingTeam: "team_a",
      outId: "a1",
    });
    expect(picked).toBe("earlier");
  });

  it("picks the closest rating match in balanced mode and returns null if only paired players wait", () => {
    const picked = selectCourtReplacement({
      style: "balanced",
      roster: [
        { playerId: "a1", team: "team_a", rating: 4.0 },
        { playerId: "a2", team: "team_a", rating: 3.0 },
        { playerId: "b1", team: "team_b", rating: 3.6 },
        { playerId: "b2", team: "team_b", rating: 3.4 },
      ],
      waiting: [
        { playerId: "low", rating: 2.2, pairId: null, joinedAt: "2026-12-01T01:00:00Z" },
        { playerId: "fit", rating: 4.0, pairId: null, joinedAt: "2026-12-01T01:02:00Z" },
      ],
      inCards: new Set(),
      missingTeam: "team_a",
      outId: "a1",
    });
    expect(picked).toBe("fit");

    const none = selectCourtReplacement({
      style: "balanced",
      roster: [
        { playerId: "a1", team: "team_a", rating: 4.0 },
        { playerId: "a2", team: "team_a", rating: 3.0 },
      ],
      waiting: [
        { playerId: "p1", rating: 3.5, pairId: "pair-1", joinedAt: "2026-12-01T01:00:00Z" },
        { playerId: "p2", rating: 3.5, pairId: "pair-1", joinedAt: "2026-12-01T01:00:01Z" },
      ],
      inCards: new Set(),
      missingTeam: "team_a",
      outId: "a1",
    });
    expect(none).toBeNull();
  });
});
