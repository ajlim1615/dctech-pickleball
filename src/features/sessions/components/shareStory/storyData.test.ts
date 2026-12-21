import { describe, expect, it } from "vitest";
import type { SessionRankedPlayer } from "../../utils/sessionLeaderboard";
import { buildStoryData, formatPointDiff, playerInitials } from "./storyData";

function player(id: string, over: Partial<SessionRankedPlayer> = {}): SessionRankedPlayer {
  return {
    id,
    full_name: `Player ${id}`,
    display_name: id,
    avatar_url: null,
    skill_rating: 3,
    games_played: 4,
    games_won: 2,
    games_lost: 2,
    win_rate: 50,
    points_scored: 40,
    points_conceded: 38,
    point_diff: 2,
    schedule_strength: 50,
    qualified: true,
    rank: 1,
    ...over,
  };
}

describe("buildStoryData", () => {
  it("splits the champion from the rest of the top five", () => {
    const data = buildStoryData([1, 2, 3, 4, 5, 6, 7].map((r) => player(`p${r}`, { rank: r })), 12);
    expect(data.champions.map((p) => p.id)).toEqual(["p1"]);
    expect(data.others.map((p) => p.rank)).toEqual([2, 3, 4, 5]);
    expect(data.remainingCount).toBe(2);
    expect(data.totalPlayers).toBe(7);
    expect(data.totalGames).toBe(12);
  });

  it("puts everyone tied for first on the champion card and keeps shared ranks", () => {
    const data = buildStoryData([1, 1, 2, 2, 3].map((r, i) => player(`p${i}`, { rank: r })), 5);
    expect(data.champions).toHaveLength(2);
    expect(data.others.map((p) => p.rank)).toEqual([2, 2, 3]);
  });

  it("features the best qualified player even when an unqualified one ranks higher", () => {
    const data = buildStoryData(
      [player("new", { rank: 1, games_played: 1, qualified: false }), player("reg", { rank: 2 }), player("c", { rank: 3 })],
      3
    );
    expect(data.champions.map((p) => p.id)).toEqual(["reg"]);
    expect(data.others.map((p) => p.id)).toEqual(["c"]);
  });

  it("is empty when players checked in but nobody has played", () => {
    const data = buildStoryData([player("a", { games_played: 0, qualified: false })], 0);
    expect(data.isEmpty).toBe(true);
    expect(data.champions).toEqual([]);
  });

  it("hides point difference when the session does not track scores", () => {
    const noScores = { points_scored: 0, points_conceded: 0, point_diff: 0 };
    expect(buildStoryData([player("a", noScores)], 1).showPointDiff).toBe(false);
    expect(buildStoryData([player("a")], 1).showPointDiff).toBe(true);
  });
});

describe("formatting", () => {
  it("signs the point difference", () => {
    expect(formatPointDiff(24)).toBe("+24");
    expect(formatPointDiff(-3)).toBe("−3");
    expect(formatPointDiff(0)).toBe("0");
  });

  it("makes initials from messy names", () => {
    expect(playerInitials("Marco  Reyes")).toBe("MR");
    expect(playerInitials("Jo")).toBe("JO");
    expect(playerInitials("  ")).toBe("PB");
  });
});
