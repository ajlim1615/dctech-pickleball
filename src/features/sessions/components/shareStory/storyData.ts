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

/** Winner-only games are saved as 1-0, so there each player's points just equal their wins and losses. */
function tracksPoints(rankings: SessionRankedPlayer[]) {
  return rankings.some((p) => p.points_scored !== p.games_won || p.points_conceded !== p.games_lost);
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
    showPointDiff: tracksPoints(rankings),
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

export interface PersonalStory {
  /** The giant text: the win-loss record, or games played for a winless session. */
  hero: string;
  /** Filled balls, then empty ones. */
  wins: number;
  losses: number;
  stat: string;
  place: { big: string; small: string } | null;
}

const ORDINALS = ["1st", "2nd", "3rd", "4th", "5th"];

/**
 * One player's session, told the way they'd want to post it: a low finish, a
 * losing point difference or a winless record is left out rather than shown off.
 */
export function buildPersonalStory(player: SessionRankedPlayer, rankings: SessionRankedPlayer[]): PersonalStory {
  const field = plural(rankings.filter((p) => p.games_played > 0).length, "player");
  const placement = ORDINALS[player.rank - 1];

  if (player.games_won === 0) {
    return {
      hero: String(player.games_played),
      wins: player.games_played,
      losses: 0,
      stat: player.games_played === 1 ? "game played" : "games played",
      place: placement ? { big: placement, small: `of ${field}` } : null,
    };
  }

  const diff = tracksPoints(rankings) && player.point_diff > 0 ? `, ${formatPointDiff(player.point_diff)}` : "";
  return {
    hero: `${player.games_won}–${player.games_lost}`,
    wins: player.games_won,
    losses: player.games_lost,
    stat: `${player.win_rate}% win${diff}`,
    place: placement
      ? { big: placement, small: `of ${field}` }
      : { big: plural(player.games_played, "game"), small: `with ${field}` },
  };
}

/** Breaks a name into at most two lines of similar length. */
export function splitName(name: string): string[] {
  const words = name.trim().split(/\s+/);
  if (words.length < 2) return words;
  const splits = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(" "), words.slice(i + 1).join(" ")]);
  const longest = (lines: string[]) => Math.max(...lines.map((line) => line.length));
  return splits.reduce((best, split) => (longest(split) < longest(best) ? split : best));
}
