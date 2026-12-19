import type { ActiveCourtView } from "@/types";

/** Everyone in a live game on these courts. */
export function onCourtPlayerIds(courts: ActiveCourtView[]): Set<string> {
  const ids = new Set<string>();
  for (const c of courts) for (const p of c.current_match?.players ?? []) ids.add(p.player_id);
  return ids;
}

/**
 * Swaps and removals change match_players, which sends no live updates. They do
 * change the players' line entries, so re-read the courts when someone goes onto a
 * court or a player shown on one changes. Otherwise other screens (and the Call
 * players announcement) keep showing who was there before.
 */
export function queueChangeAffectsCourts(
  row: { player_id?: string | null; status?: string | null } | null | undefined,
  shownOnCourts: Set<string>
): boolean {
  if (!row?.player_id) return false;
  return row.status === "playing" || shownOnCourts.has(row.player_id);
}
