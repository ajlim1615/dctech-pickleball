import { formatRating } from "@/lib/utils";
import type { RatingRules } from "../ratingConfig";
import type { RankedPlayer } from "./leaderboard";

export type LeaderboardMode = "all_time" | "monthly";

export interface LeaderboardModeConfig {
  mode: LeaderboardMode;
  includeZeroGames: boolean;
  qualifyGames: (rules: RatingRules) => number;
  compareStanding: (a: RankedPlayer, b: RankedPlayer) => number;
  unrankedRankBadge: string;
  unrankedHeading: string;
  unrankedSubLabel: (gamesToQualify: number) => string;
  podiumHeading: (periodLabel?: string) => string;
  podiumSubtitle: (totalPlayers: number) => string;
  podiumOpenSpotFooter: (rules: RatingRules) => string;
  throneEyebrow: (periodLabel?: string) => string;
  formatPrimaryStat: (player: RankedPlayer) => string;
  formatSecondaryStat: (player: RankedPlayer) => string;
  formatThroneStats: (player: RankedPlayer) => string;
  formatUnrankedStat: (player: RankedPlayer) => string;
}

const winRatio = (p: { games_won: number; games_played: number }) =>
  p.games_played > 0 ? p.games_won / p.games_played : 0;

export function formatPointDiff(diff: number): string {
  if (diff > 0) return `+${diff}`;
  return String(diff);
}

const MODE_CONFIGS: Record<LeaderboardMode, LeaderboardModeConfig> = {
  all_time: {
    mode: "all_time",
    includeZeroGames: true,
    qualifyGames: (rules) => rules.qualifyGames,
    compareStanding: (a, b) =>
      b.skill_rating - a.skill_rating || winRatio(b) - winRatio(a) || b.games_won - a.games_won,
    unrankedRankBadge: "New",
    unrankedHeading: "New players",
    unrankedSubLabel: (n) => `${n} more ranked ${n === 1 ? "game" : "games"}`,
    podiumHeading: () => "Rankings",
    podiumSubtitle: (total) =>
      `${total} ${total === 1 ? "player" : "players"}. Ratings move after every ranked game; casual games don't count.`,
    podiumOpenSpotFooter: (rules) =>
      `Players need ${rules.qualifyGames} ranked games to get ranked.`,
    throneEyebrow: () => "All hail the #1",
    formatPrimaryStat: (p) => formatRating(p.skill_rating),
    formatSecondaryStat: (p) => `${p.games_won}W ${p.games_lost}L · ${p.win_rate}%`,
    formatThroneStats: (p) =>
      `${formatRating(p.skill_rating)} rating · ${p.games_won}-${p.games_lost} · ${p.games_played} games`,
    formatUnrankedStat: (p) => formatRating(p.skill_rating),
  },
  monthly: {
    mode: "monthly",
    includeZeroGames: false,
    qualifyGames: (rules) => rules.monthlyQualifyGames,
    compareStanding: (a, b) =>
      b.games_won - a.games_won || winRatio(b) - winRatio(a) || b.point_diff - a.point_diff,
    unrankedRankBadge: "—",
    unrankedHeading: "Not yet ranked this month",
    unrankedSubLabel: (n) => `${n} more ranked ${n === 1 ? "game" : "games"} this month`,
    podiumHeading: (periodLabel) => (periodLabel ? `${periodLabel} Rankings` : "Monthly Rankings"),
    podiumSubtitle: (total) =>
      `${total} active ${total === 1 ? "player" : "players"}. Ranked by wins, then win rate, then point diff.`,
    podiumOpenSpotFooter: (rules) =>
      `Players need ${rules.monthlyQualifyGames} ranked games this month to get ranked.`,
    throneEyebrow: (periodLabel) => `All hail the ${periodLabel ?? "Monthly"} #1`,
    formatPrimaryStat: (p) => `${p.games_won}W`,
    formatSecondaryStat: (p) =>
      `${p.win_rate}% · ${p.games_won}-${p.games_lost} · ${formatPointDiff(p.point_diff)} pts`,
    formatThroneStats: (p) =>
      `${p.games_won} ${p.games_won === 1 ? "win" : "wins"} · ${p.win_rate}% · ${p.games_won}-${p.games_lost} · ${formatPointDiff(p.point_diff)} pts`,
    formatUnrankedStat: (p) => `${p.games_won}W ${p.games_lost}L`,
  },
};

export function getLeaderboardModeConfig(mode: LeaderboardMode = "all_time"): LeaderboardModeConfig {
  return MODE_CONFIGS[mode] ?? MODE_CONFIGS.all_time;
}
