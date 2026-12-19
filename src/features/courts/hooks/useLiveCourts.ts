"use client";

import { useCallback, useEffect, useRef, useState, type SetStateAction } from "react";
import { createClient } from "@/lib/supabase/client";
import type { ActiveCourtView } from "@/types";
import { onCourtPlayerIds, queueChangeAffectsCourts } from "@/features/courts/utils/courtRefresh";

// Stable default so the sync effect below doesn't re-fire on every render.
const EMPTY_COURTS: ActiveCourtView[] = [];

/** Same shape as getCourts(): each court with its in-progress game and players (no photos). */
async function fetchCourtViews(supabase: ReturnType<typeof createClient>): Promise<Map<string, ActiveCourtView> | null> {
  const [courtsRes, matchesRes] = await Promise.all([
    supabase
      .from("courts")
      .select(
        "id, name, surface_type, status, current_match_id, sort_order, assigned_staff_id, assigned_staff:profiles!assigned_staff_id (id, full_name, display_name, skill_rating)"
      )
      .order("sort_order", { ascending: true }),
    supabase
      .from("matches")
      .select(
        "id, session_id, court_id, format, match_type, status, team_a_score, team_b_score, winning_team, started_at, ended_at, players:match_players (id, created_at, player_id, team, player:profiles (id, full_name, display_name, skill_rating))"
      )
      .eq("status", "in_progress"),
  ]);
  if (courtsRes.error || !courtsRes.data) return null;
  const matchByCourt = new Map((matchesRes.data ?? []).map((m) => [m.court_id, m]));
  return new Map(
    courtsRes.data.map((c) => [c.id, { ...c, current_match: matchByCourt.get(c.id) ?? null } as unknown as ActiveCourtView])
  );
}

/**
 * Court cards that update on their own: when a court or a game on it changes
 * (someone called up, a score, a result), the cards re-read the courts, about
 * half a second later so a burst of changes becomes one small read. Keeps the
 * same courts it was given (a session shows only its own courts).
 */
export function useLiveCourts(
  initialCourts: ActiveCourtView[] = EMPTY_COURTS,
  syncArenaList: boolean = false
) {
  const [courts, setCourtsState] = useState<ActiveCourtView[]>(initialCourts);
  const courtsRef = useRef<ActiveCourtView[]>(initialCourts);
  // Work out each new list once, here, and hand React the value. React may run an
  // update function again on later renders; ours build a new array every time, and
  // the session page re-renders on each new array (onLiveCourts), so a re-run
  // update looped the page ("Maximum update depth exceeded") and froze its buttons.
  const setCourts = useCallback((action: SetStateAction<ActiveCourtView[]>) => {
    const next = typeof action === "function" ? action(courtsRef.current) : action;
    courtsRef.current = next;
    setCourtsState(next);
  }, []);
  const idsRef = useRef<string[]>(initialCourts.map((c) => c.id));
  const syncArenaListRef = useRef(syncArenaList);

  useEffect(() => {
    syncArenaListRef.current = syncArenaList;
  }, [syncArenaList]);

  useEffect(() => {
    setCourts(initialCourts);
    idsRef.current = initialCourts.map((c) => c.id);
  }, [initialCourts, setCourts]);

  useEffect(() => {
    const supabase = createClient();
    let timer: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    function scheduleRefresh() {
      if (timer) clearTimeout(timer);
      timer = setTimeout(async () => {
        const fresh = await fetchCourtViews(supabase);
        if (cancelled || !fresh) return;
        setCourts((prev) => {
          if (syncArenaListRef.current) {
            return Array.from(fresh.values()).sort(
              (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)
            );
          }
          const ids = idsRef.current.length ? idsRef.current : prev.map((c) => c.id);
          return ids.map((id) => fresh.get(id) ?? prev.find((c) => c.id === id)).filter(Boolean) as ActiveCourtView[];
        });
      }, 500);
    }

    // The browser client is a singleton and removeChannel is async, so a shared
    // name collides when the effect re-runs or two consumers mount at once.
    const channel = supabase
      .channel(`courts:${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "courts" }, scheduleRefresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "matches" }, (payload) => {
        const nextStatus = (payload.new as { status?: string } | null)?.status;
        const prevStatus = (payload.old as { status?: string } | null)?.status;
        // Skip historical/completed match edits that don't affect active courts.
        if (nextStatus && nextStatus !== "in_progress" && prevStatus !== "in_progress") {
          return;
        }
        scheduleRefresh();
      })
      // Swaps/removals on another device only show up here (see queueChangeAffectsCourts).
      .on("postgres_changes", { event: "*", schema: "public", table: "queue_entries" }, (payload) => {
        const row = (payload.eventType === "DELETE" ? payload.old : payload.new) as { player_id?: string; status?: string } | null;
        if (queueChangeAffectsCourts(row, onCourtPlayerIds(courtsRef.current))) scheduleRefresh();
      })
      // Changes made while the channel was down (screen asleep, network drop) send no
      // events: re-read on every (re)subscribe and whenever the screen comes back.
      .subscribe((status) => {
        if (status === "SUBSCRIBED") scheduleRefresh();
      });
    const onVisible = () => {
      if (document.visibilityState === "visible") scheduleRefresh();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      supabase.removeChannel(channel);
    };
  }, [setCourts]);

  return { courts, setCourts };
}
