import { describe, expect, it } from "vitest";
import type { SessionRankedPlayer } from "../../utils/sessionLeaderboard";
import { buildPersonalStory, buildStoryData, formatPointDiff, playerInitials, splitName } from "./storyData";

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
    // Winner-only games are saved as 1-0, so points simply mirror wins and losses.
    const winnerOnly = player("a", { games_won: 6, games_lost: 1, points_scored: 6, points_conceded: 1, point_diff: 5 });
    expect(buildStoryData([winnerOnly], 1).showPointDiff).toBe(false);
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

describe("buildPersonalStory", () => {
  const field = [1, 2, 3, 4, 5, 6, 7].map((r) => player(`p${r}`, { rank: r, games_won: 3, games_lost: 1, win_rate: 75 }));

  it("leads with the record and the placement for a top five finish", () => {
    expect(buildPersonalStory(field[1], field)).toEqual({
      hero: "3–1",
      wins: 3,
      losses: 1,
      stat: "75% win, +2",
      place: { big: "2nd", small: "of 7 players" },
    });
  });

  it("counts only people who played in the placement", () => {
    const withNoShow = [...field, player("no", { rank: 8, games_played: 0 })];
    expect(buildPersonalStory(field[0], withNoShow).place).toEqual({ big: "1st", small: "of 7 players" });
  });

  it("shows games played instead of a low placement", () => {
    expect(buildPersonalStory(field[5], field).place).toEqual({ big: "4 games", small: "with 7 players" });
  });

  it("leaves out a losing point difference", () => {
    expect(buildPersonalStory(player("a", { ...field[0], point_diff: -8 }), field).stat).toBe("75% win");
  });

  it("celebrates turning up when there are no wins", () => {
    const p = player("z", { rank: 7, games_played: 5, games_won: 0, games_lost: 5, win_rate: 0, point_diff: -20 });
    expect(buildPersonalStory(p, [...field, p])).toEqual({ hero: "5", wins: 5, losses: 0, stat: "games played", place: null });
  });
});

describe("personal card wording", () => {
  it("splits names into two balanced lines", () => {
    expect(splitName("Andrea Cruz")).toEqual(["Andrea", "Cruz"]);
    expect(splitName("Maria Concepcion Villanueva-Dela Peña")).toEqual(["Maria Concepcion", "Villanueva-Dela Peña"]);
    expect(splitName("Jo")).toEqual(["Jo"]);
  });
});
