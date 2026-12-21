import type { createClient } from "@/lib/supabase/server";

/**
 * What the activity log called the court of each of these games. For games whose
 * court was removed since: the game keeps no link to it, but the log kept its name.
 */
export async function courtNamesAtTheTime(
  supabase: Awaited<ReturnType<typeof createClient>>,
  matchIds: string[]
): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  if (matchIds.length === 0) return names;
  const { data, error } = await supabase
    .from("session_events")
    .select("match_id, details")
    .in("match_id", matchIds)
    .order("created_at", { ascending: true });
  if (error) console.error("courtNamesAtTheTime failed:", error.message);
  for (const e of data ?? []) {
    const name = (e.details as { courtName?: unknown } | null)?.courtName;
    if (e.match_id && typeof name === "string" && name) names.set(e.match_id, name);
  }
  return names;
}
