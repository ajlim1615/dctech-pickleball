"use client";

import { useEffect, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  useClientUserProfile,
  type ClientUserProfile,
} from "@/hooks/useClientUserProfile";
import {
  buildPresencePayload,
  countPresenceSummary,
  isSamePresencePayload,
  normalizePresenceState,
  PRESENCE_CHANNEL_NAME,
  PRESENCE_HIDDEN_DISCONNECT_MS,
  PRESENCE_IDLE_DISCONNECT_MS,
  PRESENCE_IDLE_MS,
  PRESENCE_TRACK_COOLDOWN_MS,
  sortOnlineUsers,
  type OnlineUser,
  type PresencePayload,
  type PresenceStatus,
} from "@/features/presence/utils/presenceUtils";

export interface OnlinePresenceSnapshot {
  users: OnlineUser[];
  byUserId: ReadonlyMap<string, OnlineUser>;
  totalCount: number;
  activeCount: number;
  idleCount: number;
  isSynced: boolean;
  syncEpoch: number;
}

export interface PresenceChannelLike {
  on: (
    event: "presence",
    filter: { event: "sync" },
    cb: () => void
  ) => unknown;
  subscribe: (cb: (status: string) => void) => unknown;
  track: (payload: PresencePayload) => Promise<unknown>;
  untrack: () => Promise<unknown>;
  presenceState: () => Record<string, ReadonlyArray<Record<string, unknown>>>;
}

export interface PresenceStoreController {
  getSnapshot: () => OnlinePresenceSnapshot;
  subscribe: (listener: () => void) => () => void;
  retain: (profile: ClientUserProfile | null) => () => void;
  updateProfile: (profile: ClientUserProfile | null) => void;
  handleVisibilityChange: (hidden: boolean, immediate?: boolean) => void;
  handleUserActivity: () => void;
}

const EMPTY_SNAPSHOT: OnlinePresenceSnapshot = {
  users: [],
  byUserId: new Map<string, OnlineUser>(),
  totalCount: 0,
  activeCount: 0,
  idleCount: 0,
  isSynced: false,
  syncEpoch: 0,
};

const INITIAL_BACKOFF_MS = 2_000;
const MAX_BACKOFF_MS = 60_000;

export function createPresenceStore(deps: {
  createChannel: (name: string, presenceKey: string) => PresenceChannelLike;
  removeChannel: (channel: unknown) => Promise<unknown>;
  now?: () => number;
}): PresenceStoreController {
  const now = deps.now ?? (() => Date.now());
  const listeners = new Set<() => void>();

  let snapshot: OnlinePresenceSnapshot = EMPTY_SNAPSHOT;
  let refCount = 0;
  let activeProfile: ClientUserProfile | null = null;
  let channel: PresenceChannelLike | null = null;
  let teardownPromise: Promise<void> | null = null;
  let isSubscribed = false;
  let generation = 0;
  let syncEpoch = 0;
  let isHiddenPaused = false;
  let isIdlePaused = false;
  let status: PresenceStatus = "active";
  let lastTrackedPayload: PresencePayload | null = null;
  let lastTrackAtMs = 0;
  let backoffAttempt = 0;

  let hideTimer: ReturnType<typeof setTimeout> | null = null;
  let idleTimer: ReturnType<typeof setTimeout> | null = null;
  let idleDisconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let trackCooldownTimer: ReturnType<typeof setTimeout> | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;

  function emit(next: OnlinePresenceSnapshot) {
    snapshot = next;
    listeners.forEach((listener) => listener());
  }

  function clearTimer(
    ref: ReturnType<typeof setTimeout> | null
  ): null {
    if (ref !== null) clearTimeout(ref);
    return null;
  }

  function clearAllTimers() {
    hideTimer = clearTimer(hideTimer);
    idleTimer = clearTimer(idleTimer);
    idleDisconnectTimer = clearTimer(idleDisconnectTimer);
    trackCooldownTimer = clearTimer(trackCooldownTimer);
    retryTimer = clearTimer(retryTimer);
  }

  function startIdleDisconnectTimer() {
    idleDisconnectTimer = clearTimer(idleDisconnectTimer);
    if (
      !channel ||
      !isSubscribed ||
      isHiddenPaused ||
      isIdlePaused ||
      status !== "idle"
    ) {
      return;
    }
    idleDisconnectTimer = setTimeout(() => {
      idleDisconnectTimer = null;
      if (!channel || !isSubscribed || isHiddenPaused || status !== "idle") {
        return;
      }
      isIdlePaused = true;
      retryTimer = clearTimer(retryTimer);
      teardownChannel(true);
    }, PRESENCE_IDLE_DISCONNECT_MS);
  }

  function resetIdleTimer() {
    idleTimer = clearTimer(idleTimer);
    if (!channel || !isSubscribed || isHiddenPaused || isIdlePaused || status === "idle") {
      return;
    }
    idleTimer = setTimeout(() => {
      idleTimer = null;
      if (!channel || !isSubscribed || isHiddenPaused || isIdlePaused) return;
      status = "idle";
      scheduleTrack(false);
      startIdleDisconnectTimer();
    }, PRESENCE_IDLE_MS);
  }

  function performTrack(ch: PresenceChannelLike, gen: number, payload: PresencePayload) {
    if (gen !== generation || ch !== channel || !isSubscribed) return;
    if (isSamePresencePayload(lastTrackedPayload, payload)) return;
    lastTrackedPayload = payload;
    lastTrackAtMs = now();
    void ch.track(payload).catch(() => {
      // Presence is best-effort UI metadata; ignore transient track errors.
    });
  }

  function scheduleTrack(immediate: boolean) {
    if (!channel || !isSubscribed || !activeProfile) return;
    const payload = buildPresencePayload(activeProfile, status);
    if (isSamePresencePayload(lastTrackedPayload, payload)) return;

    const currentCh = channel;
    const currentGen = generation;

    if (immediate || lastTrackAtMs === 0) {
      trackCooldownTimer = clearTimer(trackCooldownTimer);
      performTrack(currentCh, currentGen, payload);
      return;
    }

    const elapsed = now() - lastTrackAtMs;
    if (elapsed >= PRESENCE_TRACK_COOLDOWN_MS) {
      trackCooldownTimer = clearTimer(trackCooldownTimer);
      performTrack(currentCh, currentGen, payload);
      return;
    }

    if (trackCooldownTimer === null) {
      const waitMs = Math.max(0, PRESENCE_TRACK_COOLDOWN_MS - elapsed);
      trackCooldownTimer = setTimeout(() => {
        trackCooldownTimer = null;
        if (currentGen !== generation || !channel || !isSubscribed || !activeProfile) {
          return;
        }
        const latestPayload = buildPresencePayload(activeProfile, status);
        performTrack(channel, generation, latestPayload);
      }, waitMs);
    }
  }

  function teardownChannel(resetSnapshot: boolean, skipUntrack = false) {
    const wasSubscribed = isSubscribed;
    generation += 1;
    isSubscribed = false;
    lastTrackedPayload = null;
    lastTrackAtMs = 0;
    idleTimer = clearTimer(idleTimer);
    idleDisconnectTimer = clearTimer(idleDisconnectTimer);
    trackCooldownTimer = clearTimer(trackCooldownTimer);

    const prev = channel;
    channel = null;

    if (prev) {
      const removePrev = () =>
        deps.removeChannel(prev).then(
          () => undefined,
          () => undefined
        );
      const pending =
        wasSubscribed && !skipUntrack
          ? prev.untrack().then(removePrev, removePrev)
          : removePrev();
      const tracked = pending.then(() => {
        if (teardownPromise === tracked) {
          teardownPromise = null;
        }
      });
      teardownPromise = tracked;
    }

    if (resetSnapshot && snapshot.isSynced) {
      syncEpoch += 1;
      emit({
        ...EMPTY_SNAPSHOT,
        syncEpoch,
      });
    } else if (resetSnapshot && snapshot.users.length > 0) {
      emit({
        ...EMPTY_SNAPSHOT,
        syncEpoch,
      });
    }
  }

  function scheduleReconnect() {
    if (refCount <= 0 || !activeProfile || isHiddenPaused || isIdlePaused) return;
    if (retryTimer !== null) return;
    const delayMs = Math.min(
      MAX_BACKOFF_MS,
      INITIAL_BACKOFF_MS * Math.pow(2, backoffAttempt)
    );
    backoffAttempt += 1;
    retryTimer = setTimeout(() => {
      retryTimer = null;
      connectIfNeeded();
    }, delayMs);
  }

  function connectIfNeeded() {
    if (refCount <= 0 || !activeProfile || isHiddenPaused || isIdlePaused) return;
    if (channel !== null) return;

    if (teardownPromise !== null) {
      const waitingOn = teardownPromise;
      void waitingOn.then(() => {
        if (teardownPromise === null) {
          connectIfNeeded();
        }
      });
      return;
    }

    retryTimer = clearTimer(retryTimer);
    const currentGen = ++generation;
    const profile = activeProfile;
    const ch = deps.createChannel(PRESENCE_CHANNEL_NAME, profile.id);
    channel = ch;

    ch.on("presence", { event: "sync" }, () => {
      if (currentGen !== generation || ch !== channel) return;
      const raw = ch.presenceState();
      const normalized = normalizePresenceState(raw);
      const sorted = sortOnlineUsers(normalized, activeProfile?.id ?? null);
      const summary = countPresenceSummary(sorted);
      const byUserId = new Map<string, OnlineUser>();
      for (const user of sorted) {
        byUserId.set(user.userId, user);
      }
      if (!snapshot.isSynced) {
        syncEpoch += 1;
      }
      emit({
        users: sorted,
        byUserId,
        totalCount: summary.total,
        activeCount: summary.active,
        idleCount: summary.idle,
        isSynced: true,
        syncEpoch,
      });
    });

    ch.subscribe((subStatus: string) => {
      if (currentGen !== generation || ch !== channel) return;
      if (subStatus === "SUBSCRIBED") {
        isSubscribed = true;
        backoffAttempt = 0;
        scheduleTrack(true);
        if (status === "idle") {
          startIdleDisconnectTimer();
        } else {
          resetIdleTimer();
        }
      } else if (
        subStatus === "CHANNEL_ERROR" ||
        subStatus === "TIMED_OUT" ||
        subStatus === "CLOSED"
      ) {
        teardownChannel(true, true);
        scheduleReconnect();
      }
    });
  }

  return {
    getSnapshot() {
      return snapshot;
    },

    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    retain(profile: ClientUserProfile | null) {
      refCount += 1;
      if (profile !== null) {
        activeProfile = profile;
      }
      connectIfNeeded();

      let released = false;
      return () => {
        if (released) return;
        released = true;
        refCount = Math.max(0, refCount - 1);
        if (refCount === 0) {
          clearAllTimers();
          activeProfile = null;
          isHiddenPaused = false;
          isIdlePaused = false;
          status = "active";
          backoffAttempt = 0;
          teardownChannel(true);
        }
      };
    },

    updateProfile(profile: ClientUserProfile | null) {
      const prevId = activeProfile?.id ?? null;
      const nextId = profile?.id ?? null;
      activeProfile = profile;

      if (!profile) {
        retryTimer = clearTimer(retryTimer);
        teardownChannel(true);
        return;
      }

      if (prevId !== nextId) {
        status = "active";
        isIdlePaused = false;
        backoffAttempt = 0;
        teardownChannel(true);
        connectIfNeeded();
        return;
      }

      if (!channel) {
        connectIfNeeded();
      } else if (isSubscribed) {
        scheduleTrack(false);
      }
    },

    handleVisibilityChange(hidden: boolean, immediate = false) {
      if (hidden) {
        if (immediate) {
          hideTimer = clearTimer(hideTimer);
          isHiddenPaused = true;
          retryTimer = clearTimer(retryTimer);
          teardownChannel(true);
          return;
        }
        if (isIdlePaused) {
          isHiddenPaused = true;
          return;
        }
        if (hideTimer !== null || isHiddenPaused) return;
        hideTimer = setTimeout(() => {
          hideTimer = null;
          isHiddenPaused = true;
          retryTimer = clearTimer(retryTimer);
          teardownChannel(true);
        }, PRESENCE_HIDDEN_DISCONNECT_MS);
      } else {
        hideTimer = clearTimer(hideTimer);
        if (isHiddenPaused || isIdlePaused) {
          isHiddenPaused = false;
          isIdlePaused = false;
          status = "active";
          backoffAttempt = 0;
          connectIfNeeded();
        } else {
          if (status === "idle") {
            status = "active";
            idleDisconnectTimer = clearTimer(idleDisconnectTimer);
            scheduleTrack(false);
          }
          resetIdleTimer();
        }
      }
    },

    handleUserActivity() {
      if (isHiddenPaused) return;
      if (isIdlePaused) {
        isIdlePaused = false;
        status = "active";
        backoffAttempt = 0;
        connectIfNeeded();
        return;
      }
      if (!channel || !isSubscribed) return;
      if (status === "idle") {
        status = "active";
        idleDisconnectTimer = clearTimer(idleDisconnectTimer);
        scheduleTrack(false);
      }
      resetIdleTimer();
    },
  };
}

let browserStore: PresenceStoreController | null = null;
let browserListenerRefCount = 0;

function getBrowserPresenceStore(): PresenceStoreController {
  if (!browserStore) {
    browserStore = createPresenceStore({
      createChannel: (name, presenceKey) => {
        const supabase = createClient();
        return supabase.channel(name, {
          config: { presence: { key: presenceKey } },
        }) as unknown as PresenceChannelLike;
      },
      removeChannel: async (ch) => {
        const supabase = createClient();
        await supabase.removeChannel(ch as Parameters<typeof supabase.removeChannel>[0]);
      },
    });
  }
  return browserStore;
}

function retainBrowserEvents(store: PresenceStoreController): () => void {
  if (typeof document === "undefined" || typeof window === "undefined") {
    return () => {};
  }

  browserListenerRefCount += 1;
  const onVisibility = () => {
    store.handleVisibilityChange(document.visibilityState === "hidden");
  };
  const onPageHide = () => {
    store.handleVisibilityChange(true, true);
  };
  const onPageShow = (event: PageTransitionEvent) => {
    if (event.persisted) {
      store.handleVisibilityChange(document.visibilityState === "hidden");
    }
  };
  const onActivity = () => {
    store.handleUserActivity();
  };

  if (browserListenerRefCount === 1) {
    if (document.visibilityState === "hidden") {
      store.handleVisibilityChange(true, true);
    }
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("pointerdown", onActivity, { passive: true });
    window.addEventListener("keydown", onActivity, { passive: true });
    window.addEventListener("touchstart", onActivity, { passive: true });

    // Store cleanup on window-scoped closure via singleton handler references.
    activeBrowserCleanup = () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("pointerdown", onActivity);
      window.removeEventListener("keydown", onActivity);
      window.removeEventListener("touchstart", onActivity);
    };
  }

  let released = false;
  return () => {
    if (released) return;
    released = true;
    browserListenerRefCount = Math.max(0, browserListenerRefCount - 1);
    if (browserListenerRefCount === 0 && activeBrowserCleanup) {
      activeBrowserCleanup();
      activeBrowserCleanup = null;
    }
  };
}

let activeBrowserCleanup: (() => void) | null = null;

function usePresenceLifecycle(enabled: boolean): PresenceStoreController {
  const pathname = usePathname();
  const isAuthPage = pathname === "/login" || pathname === "/set-password";
  const isActive = enabled && !isAuthPage;
  const profile = useClientUserProfile(isActive);
  const store = getBrowserPresenceStore();

  useEffect(() => {
    if (!isActive) return;
    // Register browser listeners (and initial hidden check) before retain()
    // so a tab restored in the background does not connect until focused.
    const releaseEvents = retainBrowserEvents(store);
    const releaseStore = store.retain(profile);
    return () => {
      releaseStore();
      releaseEvents();
    };
    // Retain once per mount; profile changes flow through updateProfile below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isActive, store]);

  useEffect(() => {
    if (!isActive) return;
    store.updateProfile(profile);
  }, [isActive, profile, store]);

  return store;
}

function getServerSnapshot(): OnlinePresenceSnapshot {
  return EMPTY_SNAPSHOT;
}

/** Full online list + counts (use in OnlineUsersPill popover). */
export function useOnlinePresence(enabled = true): OnlinePresenceSnapshot {
  const store = usePresenceLifecycle(enabled);
  const snapshot = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    getServerSnapshot
  );
  return enabled ? snapshot : EMPTY_SNAPSHOT;
}

/** Primitive count + synced flag (re-renders only when count, synced, or syncEpoch changes). */
export function useOnlineCount(enabled = true): {
  totalCount: number;
  isSynced: boolean;
  syncEpoch: number;
} {
  const store = usePresenceLifecycle(enabled);
  const encoded = useSyncExternalStore(
    store.subscribe,
    () => {
      const s = store.getSnapshot();
      return s.isSynced ? `${s.syncEpoch}:${s.totalCount}` : "";
    },
    () => ""
  );

  if (!enabled || !encoded) {
    return { totalCount: 0, isSynced: false, syncEpoch: 0 };
  }
  const [epochStr, countStr] = encoded.split(":");
  return {
    totalCount: Number(countStr),
    isSynced: true,
    syncEpoch: Number(epochStr),
  };
}

/** Single-user status primitive (re-renders only when that user's status changes). */
export function useUserPresenceStatus(
  userId: string | null | undefined,
  enabled = true
): PresenceStatus | null {
  const store = usePresenceLifecycle(enabled && Boolean(userId));
  const status = useSyncExternalStore(
    store.subscribe,
    () => {
      if (!userId) return null;
      return store.getSnapshot().byUserId.get(userId)?.status ?? null;
    },
    () => null
  );
  return enabled && userId ? status : null;
}
