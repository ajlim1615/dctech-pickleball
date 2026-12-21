import type { createClient } from "@/lib/supabase/server";
import { completeCourtNames } from "@/features/sessions/utils/courtNames";
import { parseSessionMetadata, setSessionCourtNames } from "@/lib/utils";

/**
 * While a session is live, the real court rows carry its court names, so open
 * screens hear about a rename through the live court updates they already get.
 * Courts the session never named become "Court N", and that is saved on the
 * session too, so its past games keep the right names after the next session.
 * Does nothing unless the session is live.
 */
export async function syncLiveCourtNames(
  supabase: Awaited<ReturnType<typeof createClient>>,
  sessionId: string
): Promise<void> {
  const [{ data: session }, { data: courts }] = await Promise.all([
    supabase.from("sessions").select("status, description").eq("id", sessionId).maybeSingle(),
    supabase.from("courts").select("id, name, sort_order").order("sort_order", { ascending: true }),
  ]);
  if (!session || session.status !== "active" || !courts?.length) return;

  const saved = parseSessionMetadata(session.description).courtNames;
  const names = completeCourtNames(saved, courts.map((c, i) => c.sort_order ?? i + 1));
  const now = new Date().toISOString();
  const writes: PromiseLike<{ error: { message: string } | null }>[] = courts
    .map((c, i) => ({ id: c.id, was: c.name, name: names[String(c.sort_order ?? i + 1)] }))
    .filter((c) => c.was !== c.name)
    .map((c) => supabase.from("courts").update({ name: c.name, updated_at: now }).eq("id", c.id));
  if (Object.keys(names).length !== Object.keys(saved).length) {
    writes.push(
      supabase
        .from("sessions")
        .update({ description: setSessionCourtNames(session.description, names) })
        .eq("id", sessionId)
    );
  }
  for (const { error } of await Promise.all(writes)) {
    if (error) console.error("syncLiveCourtNames failed:", error.message);
  }
}
