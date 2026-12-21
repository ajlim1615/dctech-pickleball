"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireAdminUser } from "@/lib/security/authGuard";

/** Returns the player IDs marked as paid for a given session. Gracefully returns [] if table isn't migrated yet. */
export async function getSessionPaidPlayerIds(sessionId: string): Promise<string[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("session_payments")
    .select("player_id")
    .eq("session_id", sessionId);

  if (error || !data) return [];
  return data.map((row) => row.player_id);
}

/** Admin-only: marks a player as Paid or Unpaid for a session. */
export async function setPlayerPaid(
  sessionId: string,
  playerId: string,
  paid: boolean
): Promise<{ success?: boolean; error?: string }> {
  const auth = await requireAdminUser();
  if (auth.error) return { error: auth.error };

  if (!sessionId || !playerId) {
    return { error: "Missing session or player." };
  }

  const supabase = await createClient();
  if (paid) {
    const { error } = await supabase
      .from("session_payments")
      .upsert(
        {
          session_id: sessionId,
          player_id: playerId,
          paid_at: new Date().toISOString(),
          marked_by: auth.context?.userId ?? null,
        },
        { onConflict: "session_id,player_id" }
      );
    if (error) return { error: error.message };
  } else {
    const { error } = await supabase
      .from("session_payments")
      .delete()
      .eq("session_id", sessionId)
      .eq("player_id", playerId);
    if (error) return { error: error.message };
  }

  revalidatePath(`/sessions/${sessionId}`);
  return { success: true };
}
