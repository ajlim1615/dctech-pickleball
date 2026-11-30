import { describe, it, expect } from "vitest";
import { buildMonthlyChampions, type MonthlyPlayerRow } from "@/features/rankings/utils/champions";
import type { LeaderboardProfile } from "@/features/rankings/utils/leaderboard";
import { RATING_RULES } from "@/features/rankings/ratingConfig";

const prof = (id: string, name: string): LeaderboardProfile => ({
  id,
  email: `${id}@dctechmicro.com`,
  full_name: name,
  display_name: name,
  avatar_url: null,
  skill_rating: 2.5,
  role: "player",
  is_active: true,
  employee_no: 1,
  is_guest: false,
});

const row = (
  month: string,
  player_id: string,
  games: number,
  wins: number,
  points_for = 50,
  points_against = 30,
): MonthlyPlayerRow => ({
  month,
  player_id,
  games,
  wins,
  losses: games - wins,
  points_for,
  points_against,
});

describe("buildMonthlyChampions", () => {
  it("picks #1 champion per completed past month, excludes current month, and sorts newest first", () => {
    const profiles = [prof("dean", "Dean"), prof("efren", "Efren"), prof("erika", "Erika")];
    const rows: MonthlyPlayerRow[] = [
      // Current month (2026-11) -> excluded (month not finished yet)
      row("2026-11", "dean", 9, 9, 99, 55),
      // Oct 2026 -> Efren wins (7W > 5W)
      row("2026-10", "dean", 6, 5, 65, 50),
      row("2026-10", "efren", 8, 7, 88, 60),
      // Sep 2026 -> exact tie between Dean and Erika -> co-champions
      row("2026-09", "dean", 5, 4, 55, 40),
      row("2026-09", "erika", 5, 4, 55, 40),
      // Aug 2026 -> nobody qualified (< 3 games) -> omitted
      row("2026-08", "dean", 2, 2, 22, 10),
    ];

    const champions = buildMonthlyChampions(profiles, rows, "2026-11", RATING_RULES);
    expect(champions.map((c) => c.month)).toEqual(["2026-10", "2026-09"]);
    expect(champions[0].winners.map((w) => w.id)).toEqual(["efren"]);
    expect(champions[1].winners.map((w) => w.id)).toEqual(["dean", "erika"]);
  });
});
