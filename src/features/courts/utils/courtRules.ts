import type { MatchingStyle } from "@/features/queue/matchmaking";
import { pickReplacement } from "@/features/queue/upNext/buildCards";
import type { UpNextCard } from "@/features/queue/upNext/types";
import type { Profile } from "@/types";

type Team = "team_a" | "team_b";

/**
 * Which Up Next card a free court shows. A card bound to this court comes first.
 * Otherwise unbound cards go to free courts in order, skipping courts that have
 * their own bound card.
 */
export function cardForFreeCourt(courtId: string, freeCourtIds: string[], cards: UpNextCard[]): UpNextCard | null {
  const ordered = cards.toSorted((a, b) => a.position - b.position);
  const bound = ordered.find((c) => c.targetCourtId === courtId);
  if (bound) return bound;

  // An incomplete card (an admin is still filling it) never holds up the full ones.
  const unbound = ordered.filter((c) => c.targetCourtId === null && isFull(c));
  const courtsUsingUnbound = freeCourtIds.filter((id) => !ordered.some((c) => c.targetCourtId === id));
  const k = courtsUsingUnbound.indexOf(courtId);
  return k >= 0 ? unbound[k] ?? null : null;
}

/** A result can only be saved with both teams full. */
export function canSaveResult(teamA: string[], teamB: string[], perSide: 1 | 2): boolean {
  return teamA.length === perSide && teamB.length === perSide;
}

function isFull(card: UpNextCard) {
  return card.teamA.length === card.perSide && card.teamB.length === card.perSide;
}

/** Send to Court is possible when the card is full and its court (or any court, if unbound) is free. */
export function canSendCard(card: UpNextCard, freeCourtIds: string[]): boolean {
  if (!isFull(card)) return false;
  return card.targetCourtId ? freeCourtIds.includes(card.targetCourtId) : freeCourtIds.length > 0;
}

export type ChooseSlotsState = { teamA: string[]; teamB: string[]; active: Team; perSide: 1 | 2 };
export type ChooseSlotsAction = { type: "pick" | "clear"; playerId: string };

/**
 * Choose Players: a pick fills the active team's next slot, then moves to the other
 * team if it has room. Clearing a player makes their team active again.
 */
export function chooseSlotsReducer(state: ChooseSlotsState, action: ChooseSlotsAction): ChooseSlotsState {
  const key = (team: Team) => (team === "team_a" ? "teamA" : "teamB");
  const other = (team: Team): Team => (team === "team_a" ? "team_b" : "team_a");

  if (action.type === "clear") {
    const team: Team | null = state.teamA.includes(action.playerId)
      ? "team_a"
      : state.teamB.includes(action.playerId)
        ? "team_b"
        : null;
    if (!team) return state;
    return { ...state, [key(team)]: state[key(team)].filter((id) => id !== action.playerId), active: team };
  }

  if (state.teamA.includes(action.playerId) || state.teamB.includes(action.playerId)) return state;
  const target: Team | null =
    state[key(state.active)].length < state.perSide
      ? state.active
      : state[key(other(state.active))].length < state.perSide
        ? other(state.active)
        : null;
  if (!target) return state;

  const next = { ...state, [key(target)]: [...state[key(target)], action.playerId] };
  const nextActive = next[key(target)].length < state.perSide ? target : other(target);
  return { ...next, active: next[key(nextActive)].length < state.perSide ? nextActive : target };
}

export interface MatchPlayerRowLike {
  id?: string | null;
  created_at?: string | null;
  team?: string | null;
  player?: Profile | null;
  profile?: Profile | null;
}

/**
 * Extracts one team's profiles in stable slot order `(created_at, id)`.
 * `replace_match_player` updates `player_id` in place on an existing `match_players`
 * row (keeping its `created_at` and `id`), so sorting prevents Postgres heap order
 * from visually flipping both slots on the team after a replace.
 */
export function extractTeamPlayers(
  players: ReadonlyArray<MatchPlayerRowLike> | null | undefined,
  team: Team
): Profile[] {
  if (!players || players.length === 0) return [];
  return players
    .filter((row) => row.team === team)
    .toSorted((a, b) => {
      const aTime = a.created_at ?? "";
      const bTime = b.created_at ?? "";
      if (aTime !== bTime) return aTime < bTime ? -1 : 1;
      const aId = a.id ?? a.player?.id ?? a.profile?.id ?? "";
      const bId = b.id ?? b.player?.id ?? b.profile?.id ?? "";
      if (aId === bId) return 0;
      return aId < bId ? -1 : 1;
    })
    .map((row) => (row.player || row.profile || (row as unknown as Profile)) as Profile)
    .filter((profile): profile is Profile => Boolean(profile && profile.id));
}

/**
 * Shared Auto-pick selector used by both the server action (`bestFor`) and the
 * client preview (`CourtCard`), so both sort `waiting` by `joinedAt` ascending
 * and apply the exact same `pickReplacement` rules.
 */
export function selectCourtReplacement(input: {
  style: MatchingStyle;
  roster: ReadonlyArray<{ playerId: string; team: Team; rating?: number | null }>;
  waiting: ReadonlyArray<{
    playerId: string;
    rating?: number | null;
    pairId?: string | null;
    joinedAt?: string | null;
  }>;
  inCards: ReadonlySet<string>;
  missingTeam: Team;
  outId?: string;
  random?: () => number;
}): string | null {
  const staying = input.roster.filter((r) => r.playerId !== input.outId);
  const ratings: Record<string, number> = {};
  for (const r of staying) {
    if (typeof r.rating === "number" && Number.isFinite(r.rating)) {
      ratings[r.playerId] = r.rating;
    }
  }
  const orderedLine = input.waiting
    .toSorted((a, b) => {
      const aJoin = a.joinedAt ?? "";
      const bJoin = b.joinedAt ?? "";
      if (aJoin === bJoin) return 0;
      return aJoin < bJoin ? -1 : 1;
    })
    .map((q) => ({
      playerId: q.playerId,
      rating: q.rating ?? null,
      pairId: q.pairId ?? null,
    }));

  return pickReplacement({
    style: input.style,
    line: orderedLine,
    staying: {
      teamA: staying.filter((r) => r.team === "team_a").map((r) => r.playerId),
      teamB: staying.filter((r) => r.team === "team_b").map((r) => r.playerId),
    },
    missingTeam: input.missingTeam,
    inCards: new Set(input.inCards),
    random: input.random ?? Math.random,
    ratings,
  });
}
