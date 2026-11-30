import { describe, it, expect } from "vitest";
import { buildLeaderboard, type PlayerTotals } from "@/features/rankings/utils/leaderboard";
import { formatPointDiff } from "@/features/rankings/utils/leaderboardModes";
import { RATING_RULES } from "@/features/rankings/ratingConfig";
import type { Profile } from "@/types";

const prof = (id: string, name: string, rating: number): Profile =>
  ({ id, full_name: name, display_name: name, skill_rating: rating }) as unknown as Profile;

const tot = (id: string, games: number, wins: number, pointsFor = 0, pointsAgainst = 0): PlayerTotals => ({
  player_id: id,
  games,
  wins,
  losses: games - wins,
  points_for: pointsFor,
  points_against: pointsAgainst,
});

describe("buildLeaderboard", () => {
  it("ranks by rating, not wins", () => {
    const res = buildLeaderboard(
      [prof("b", "B", 2.2), prof("a", "A", 2.4)],
      [tot("a", 5, 2), tot("b", 9, 7)],
    );
    expect(res.map((p) => p.id)).toEqual(["a", "b"]);
    expect(res.map((p) => p.rank)).toEqual([1, 2]);
  });

  it("needs 3 ranked games to be ranked", () => {
    const [p] = buildLeaderboard([prof("a", "A", 3)], [tot("a", 2, 2)]);
    expect(p.qualified).toBe(false);
    expect(p.rank).toBeNull();
    expect(p.gamesToQualify).toBe(1);
  });

  it("ties fall back to win rate, then wins, then name", () => {
    const res = buildLeaderboard(
      [prof("d", "dan", 3), prof("c", "Cat", 3), prof("b", "Bob", 3), prof("a", "Ann", 3)],
      [tot("a", 10, 5), tot("b", 5, 4), tot("c", 10, 8), tot("d", 10, 8)],
    );
    // c,d 80% (c,d 8 wins) ; b 80% with 4 wins ; a 50%
    expect(res.map((p) => p.id)).toEqual(["c", "d", "b", "a"]);
  });

  it("gives players level on rating, win rate and wins the same rank, then skips", () => {
    const res = buildLeaderboard(
      [prof("a", "Ann", 3), prof("z", "Zed", 3), prof("b", "Bob", 3), prof("c", "Cy", 2.5)],
      [tot("a", 5, 3), tot("z", 5, 3), tot("b", 5, 4), tot("c", 5, 5)],
    );
    // b leads on win rate; Ann and Zed are level (listed by name); Cy is lower rated.
    expect(res.map((p) => p.id)).toEqual(["b", "a", "z", "c"]);
    expect(res.map((p) => p.rank)).toEqual([1, 2, 2, 4]);
    expect(res.map((p) => p.tied)).toEqual([false, true, true, false]);
  });

  it("breaks no tie on name alone", () => {
    const res = buildLeaderboard(
      [prof("a", "Same", 3), prof("b", "Same", 3), prof("c", "Same", 3)],
      [tot("a", 5, 3), tot("b", 5, 3), tot("c", 5, 3)],
    );
    expect(res.map((p) => p.rank)).toEqual([1, 1, 1]);
  });

  it("treats equal win rates from different game counts as a tie only when wins match too", () => {
    const res = buildLeaderboard(
      [prof("a", "Ann", 3), prof("b", "Bob", 3)],
      [tot("a", 10, 6), tot("b", 5, 3)],
    );
    // Both 60%, but Ann has more wins.
    expect(res.map((p) => p.rank)).toEqual([1, 2]);
  });

  it("ignores games outside counted totals", () => {
    const [p] = buildLeaderboard([prof("a", "A", 2)], []);
    expect(p.games_played).toBe(0);
    expect(p.rank).toBeNull();
    expect(p.win_rate).toBe(0);
  });

  it("computes W-L and win rate", () => {
    const [p] = buildLeaderboard([prof("a", "A", 2)], [tot("a", 5, 3)]);
    expect(p.games_won).toBe(3);
    expect(p.games_lost).toBe(2);
    expect(p.win_rate).toBe(60);
    expect(p.qualified).toBe(true);
  });

  it("lists new players after ranked ones by games desc then name", () => {
    const res = buildLeaderboard(
      [prof("n1", "zed", 5), prof("n2", "amy", 5), prof("n3", "bob", 5), prof("r", "R", 1.5)],
      [tot("n1", 1, 1), tot("n2", 1, 1), tot("n3", 2, 1), tot("r", 3, 0)],
    );
    expect(res.map((p) => p.id)).toEqual(["r", "n3", "n2", "n1"]);
    expect(res.map((p) => p.rank)).toEqual([1, null, null, null]);
  });
});

describe("buildLeaderboard (monthly)", () => {
  it("ranks by wins first, ignoring higher all-time skill rating or 100% small-sample win rate", () => {
    const res = buildLeaderboard(
      [prof("erika", "Erika", 3.8), prof("efren", "Efren", 2.2), prof("dean", "Dean", 3.0)],
      [
        tot("erika", 4, 4, 44, 40),
        tot("efren", 8, 7, 88, 50),
        tot("dean", 9, 9, 99, 55),
      ],
      RATING_RULES,
      "monthly",
    );
    expect(res.map((p) => p.id)).toEqual(["dean", "efren", "erika"]);
    expect(res.map((p) => p.rank)).toEqual([1, 2, 3]);
  });

  it("breaks equal wins by win rate, then by point_diff descending including negatives", () => {
    const res = buildLeaderboard(
      [prof("a", "Ann", 2.5), prof("b", "Bob", 2.5), prof("c", "Cy", 2.5), prof("d", "Dan", 2.5)],
      [
        // All have 4 wins:
        // a: 4/5 (80%) -> #1
        // b: 4/8 (50%, +10 diff) -> #2
        // c: 4/8 (50%, -5 diff) -> #3
        // d: 4/8 (50%, -12 diff) -> #4
        tot("a", 5, 4, 50, 45),
        tot("b", 8, 4, 80, 70),
        tot("c", 8, 4, 65, 70),
        tot("d", 8, 4, 58, 70),
      ],
      RATING_RULES,
      "monthly",
    );
    expect(res.map((p) => p.id)).toEqual(["a", "b", "c", "d"]);
    expect(res.map((p) => p.point_diff)).toEqual([5, 10, -5, -12]);
    expect(res.map((p) => p.rank)).toEqual([1, 2, 3, 4]);
  });

  it("shares competition rank and sets tied when win rate, wins, and point_diff match", () => {
    const res = buildLeaderboard(
      [prof("z", "Zed", 2.1), prof("a", "Ann", 3.5), prof("c", "Cy", 2.9)],
      [tot("z", 5, 4, 55, 40), tot("a", 5, 4, 55, 40), tot("c", 5, 3, 45, 40)],
      RATING_RULES,
      "monthly",
    );
    expect(res.map((p) => p.id)).toEqual(["a", "z", "c"]);
    expect(res.map((p) => p.rank)).toEqual([1, 1, 3]);
    expect(res.map((p) => p.tied)).toEqual([true, true, false]);
  });

  it("excludes players with 0 games in that month", () => {
    const res = buildLeaderboard(
      [prof("active", "Active", 2.5), prof("inactive", "Inactive", 4.0)],
      [tot("active", 3, 2, 33, 25)],
      RATING_RULES,
      "monthly",
    );
    expect(res.map((p) => p.id)).toEqual(["active"]);
  });

  it("keeps 1-2 game players unranked after ranked players and respects monthlyQualifyGames", () => {
    const res = buildLeaderboard(
      [prof("r", "Ranked", 2.0), prof("u1", "One", 3.0), prof("u2", "Two", 3.0)],
      [tot("r", 3, 1, 25, 30), tot("u1", 1, 1, 11, 5), tot("u2", 2, 2, 22, 10)],
      RATING_RULES,
      "monthly",
    );
    expect(res.map((p) => p.id)).toEqual(["r", "u2", "u1"]);
    expect(res.map((p) => p.rank)).toEqual([1, null, null]);
    expect(res[1].gamesToQualify).toBe(1);
    expect(res[2].gamesToQualify).toBe(2);

    const custom = buildLeaderboard(
      [prof("r", "Ranked", 2.0)],
      [tot("r", 4, 4, 44, 20)],
      { ...RATING_RULES, monthlyQualifyGames: 5 },
      "monthly",
    );
    expect(custom[0].qualified).toBe(false);
    expect(custom[0].gamesToQualify).toBe(1);
  });

  it("formats point differential with sign", () => {
    expect(formatPointDiff(12)).toBe("+12");
    expect(formatPointDiff(-4)).toBe("-4");
    expect(formatPointDiff(0)).toBe("0");
  });
});
