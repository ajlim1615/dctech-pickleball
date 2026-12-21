import { MIN_QUALIFIED_GAMES, type SessionRankedPlayer } from "../../utils/sessionLeaderboard";

const TOP_COUNT = 5;

export interface StoryData {
  /** Nobody has finished a game yet. */
  isEmpty: boolean;
  /** Everyone sharing first place among the players shown. */
  champions: SessionRankedPlayer[];
  /** The rest of the top five. */
  others: SessionRankedPlayer[];
  remainingCount: number;
  totalPlayers: number;
  totalGames: number;
  /** False for sessions that record winners only, where every difference is 0. */
  showPointDiff: boolean;
}

export function buildStoryData(rankings: SessionRankedPlayer[], totalGames: number): StoryData {
  const active = rankings.filter((p) => p.games_played > 0);
  const qualified = active.filter((p) => p.qualified ?? p.games_played >= MIN_QUALIFIED_GAMES);
  const top = (qualified.length > 0 ? qualified : active).slice(0, TOP_COUNT);
  const bestRank = top[0]?.rank;
  const derivedGames = Math.ceil(rankings.reduce((sum, p) => sum + (p.games_played || 0), 0) / 4);

  return {
    isEmpty: top.length === 0,
    champions: top.filter((p) => p.rank === bestRank),
    others: top.filter((p) => p.rank !== bestRank),
    remainingCount: Math.max(0, rankings.length - top.length),
    totalPlayers: rankings.length,
    totalGames: Math.max(totalGames, derivedGames),
    showPointDiff: rankings.some((p) => p.points_scored > 0 || p.points_conceded > 0),
  };
}

export function playerName(player: SessionRankedPlayer) {
  return player.full_name || player.display_name || "Player";
}

export function playerInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "PB";
  return (parts.length > 1 ? parts[0][0] + parts[1][0] : parts[0].slice(0, 2)).toUpperCase();
}

export function formatPointDiff(diff: number) {
  if (diff === 0) return "0";
  return diff > 0 ? `+${diff}` : `−${Math.abs(diff)}`;
}

export function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}
