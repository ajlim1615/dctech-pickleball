import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  createPresenceStore,
  type PresenceChannelLike,
} from "@/features/presence/hooks/useOnlinePresence";
import {
  PRESENCE_HIDDEN_DISCONNECT_MS,
  PRESENCE_IDLE_DISCONNECT_MS,
  PRESENCE_IDLE_MS,
  PRESENCE_TRACK_COOLDOWN_MS,
  type PresencePayload,
} from "@/features/presence/utils/presenceUtils";
import type { ClientUserProfile } from "@/hooks/useClientUserProfile";

interface MockChannel extends PresenceChannelLike {
  name: string;
  presenceKey: string;
  triggerSubscribe: (status: string) => void;
  triggerSync: (state: Record<string, ReadonlyArray<Record<string, unknown>>>) => void;
  trackMock: ReturnType<typeof vi.fn>;
  untrackMock: ReturnType<typeof vi.fn>;
}

function createMockEnv(opts?: { asyncRemoveDelayMs?: number }) {
  const channels: MockChannel[] = [];
  const activeByName = new Map<string, MockChannel>();
  const removedChannels: unknown[] = [];

  const createChannel = vi.fn((name: string, presenceKey: string): PresenceChannelLike => {
    // Replicate SupabaseClient.channel() topic reuse while an earlier channel
    // has not finished removeChannel() teardown yet.
    const existing = activeByName.get(name);
    if (existing) {
      return existing;
    }

    let syncCb: (() => void) | null = null;
    let subCb: ((status: string) => void) | null = null;
    let subscribedOnce = false;
    let currentState: Record<string, ReadonlyArray<Record<string, unknown>>> = {};

    const trackMock = vi.fn<(payload: PresencePayload) => Promise<string>>(async () => "ok");
    const untrackMock = vi.fn(async () => "ok");

    const ch: MockChannel = {
      name,
      presenceKey,
      on(_event, _filter, cb) {
        if (subscribedOnce) {
          throw new Error(`cannot add 'presence' callbacks for realtime:${name} after 'subscribe()'`);
        }
        syncCb = cb;
        return ch;
      },
      subscribe(cb) {
        subscribedOnce = true;
        subCb = cb;
        return ch;
      },
      track(payload) {
        return trackMock(payload);
      },
      untrack() {
        return untrackMock();
      },
      presenceState() {
        return currentState;
      },
      triggerSubscribe(status: string) {
        subCb?.(status);
      },
      triggerSync(state) {
        currentState = state;
        syncCb?.();
      },
      trackMock,
      untrackMock,
    };
    channels.push(ch);
    activeByName.set(name, ch);
    return ch;
  });

  const removeChannel = vi.fn(async (ch: unknown) => {
    if (opts?.asyncRemoveDelayMs) {
      await new Promise((resolve) => setTimeout(resolve, opts.asyncRemoveDelayMs));
    }
    const mockCh = ch as MockChannel;
    if (activeByName.get(mockCh.name) === mockCh) {
      activeByName.delete(mockCh.name);
    }
    removedChannels.push(ch);
    return "ok";
  });

  return { channels, removedChannels, createChannel, removeChannel };
}

const SAMPLE_PROFILE: ClientUserProfile = {
  id: "u1",
  email: "juan@dctechmicro.com",
  full_name: "Juan Dela Cruz",
  display_name: "Juan",
  avatar_url: null,
  role: "player",
  skill_rating: 3.5,
};

describe("createPresenceStore", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("ref-counts multiple consumers on a single channel and cleans up when the last releases", async () => {
    const env = createMockEnv();
    const store = createPresenceStore({
      createChannel: env.createChannel,
      removeChannel: env.removeChannel,
      now: () => Date.now(),
    });

    const release1 = store.retain(SAMPLE_PROFILE);
    env.channels[0].triggerSubscribe("SUBSCRIBED");
    const release2 = store.retain(SAMPLE_PROFILE);
    expect(env.createChannel).toHaveBeenCalledTimes(1);

    release1();
    await Promise.resolve();
    expect(env.removeChannel).toHaveBeenCalledTimes(0);

    release2();
    await vi.advanceTimersByTimeAsync(0);
    expect(env.channels[0].untrackMock).toHaveBeenCalledTimes(1);
    expect(env.removeChannel).toHaveBeenCalledTimes(1);
  });

  it("ignores stale callbacks from a superseded channel after rapid retain/release/retain", async () => {
    const env = createMockEnv();
    const store = createPresenceStore({
      createChannel: env.createChannel,
      removeChannel: env.removeChannel,
      now: () => Date.now(),
    });

    const release1 = store.retain(SAMPLE_PROFILE);
    const firstChannel = env.channels[0];
    release1();

    const release2 = store.retain(SAMPLE_PROFILE);
    await vi.advanceTimersByTimeAsync(0);
    const secondChannel = env.channels[1];
    expect(env.createChannel).toHaveBeenCalledTimes(2);

    // Stale callback from the torn-down first channel must be ignored.
    firstChannel.triggerSubscribe("SUBSCRIBED");
    firstChannel.triggerSync({
      ghost: [{ v: 1, userId: "ghost", displayName: "Ghost", avatarUrl: null, skillRating: null, role: "player", status: "active" }],
    });
    expect(store.getSnapshot().isSynced).toBe(false);
    expect(store.getSnapshot().users).toHaveLength(0);

    // Active second channel updates state normally.
    secondChannel.triggerSubscribe("SUBSCRIBED");
    secondChannel.triggerSync({
      u1: [{ v: 1, userId: "u1", displayName: "Juan Dela Cruz", avatarUrl: null, skillRating: 3.5, role: "player", status: "active" }],
    });
    expect(store.getSnapshot().isSynced).toBe(true);
    expect(store.getSnapshot().users.map((u) => u.userId)).toEqual(["u1"]);

    release2();
  });

  it("immediately untracks and resets state when signed out (profile becomes null)", async () => {
    const env = createMockEnv();
    const store = createPresenceStore({
      createChannel: env.createChannel,
      removeChannel: env.removeChannel,
      now: () => Date.now(),
    });

    const release = store.retain(SAMPLE_PROFILE);
    env.channels[0].triggerSubscribe("SUBSCRIBED");
    env.channels[0].triggerSync({
      u1: [{ v: 1, userId: "u1", displayName: "Juan Dela Cruz", avatarUrl: null, skillRating: 3.5, role: "player", status: "active" }],
    });
    expect(store.getSnapshot().totalCount).toBe(1);

    store.updateProfile(null);
    await Promise.resolve();

    expect(env.channels[0].untrackMock).toHaveBeenCalledTimes(1);
    expect(env.removeChannel).toHaveBeenCalledTimes(1);
    expect(store.getSnapshot().isSynced).toBe(false);
    expect(store.getSnapshot().users).toHaveLength(0);

    release();
  });

  it("disconnects after 60s when hidden, cancels if visible earlier, and reconnects when visible again", async () => {
    const env = createMockEnv();
    const store = createPresenceStore({
      createChannel: env.createChannel,
      removeChannel: env.removeChannel,
      now: () => Date.now(),
    });

    const release = store.retain(SAMPLE_PROFILE);
    env.channels[0].triggerSubscribe("SUBSCRIBED");

    // Hide for 30s then return: should NOT disconnect.
    store.handleVisibilityChange(true);
    vi.advanceTimersByTime(PRESENCE_HIDDEN_DISCONNECT_MS / 2);
    store.handleVisibilityChange(false);
    vi.advanceTimersByTime(PRESENCE_HIDDEN_DISCONNECT_MS);
    expect(env.removeChannel).toHaveBeenCalledTimes(0);

    // Hide for full 60s: should disconnect.
    store.handleVisibilityChange(true);
    await vi.advanceTimersByTimeAsync(PRESENCE_HIDDEN_DISCONNECT_MS);
    expect(env.removeChannel).toHaveBeenCalledTimes(1);
    expect(store.getSnapshot().isSynced).toBe(false);

    // Become visible again: should reconnect on a fresh channel.
    store.handleVisibilityChange(false);
    await vi.advanceTimersByTimeAsync(0);
    expect(env.createChannel).toHaveBeenCalledTimes(2);

    release();
  });

  it("transitions to idle after 5 minutes, returns to active on activity, and throttles rapid track updates", async () => {
    const env = createMockEnv();
    const store = createPresenceStore({
      createChannel: env.createChannel,
      removeChannel: env.removeChannel,
      now: () => Date.now(),
    });

    const release = store.retain(SAMPLE_PROFILE);
    const ch = env.channels[0];
    ch.triggerSubscribe("SUBSCRIBED");
    expect(ch.trackMock).toHaveBeenCalledTimes(1);
    expect(ch.trackMock.mock.calls[0][0].status).toBe("active");

    // Advance 5 minutes with no activity -> transitions to idle.
    vi.advanceTimersByTime(PRESENCE_IDLE_MS);
    expect(ch.trackMock).toHaveBeenCalledTimes(2);
    expect(ch.trackMock.mock.calls[1][0].status).toBe("idle");

    // Immediately active again within cooldown -> deferred until cooldown expires.
    store.handleUserActivity();
    expect(ch.trackMock).toHaveBeenCalledTimes(2);

    vi.advanceTimersByTime(PRESENCE_TRACK_COOLDOWN_MS);
    expect(ch.trackMock).toHaveBeenCalledTimes(3);
    expect(ch.trackMock.mock.calls[2][0].status).toBe("active");

    release();
  });

  it("silently degrades on CHANNEL_ERROR and retries with exponential backoff", async () => {
    const env = createMockEnv();
    const store = createPresenceStore({
      createChannel: env.createChannel,
      removeChannel: env.removeChannel,
      now: () => Date.now(),
    });

    const release = store.retain(SAMPLE_PROFILE);
    env.channels[0].triggerSubscribe("SUBSCRIBED");
    env.channels[0].triggerSync({
      u1: [{ v: 1, userId: "u1", displayName: "Juan Dela Cruz", avatarUrl: null, skillRating: 3.5, role: "player", status: "active" }],
    });
    expect(store.getSnapshot().isSynced).toBe(true);

    env.channels[0].triggerSubscribe("CHANNEL_ERROR");
    await vi.advanceTimersByTimeAsync(0);
    expect(store.getSnapshot().isSynced).toBe(false);
    expect(store.getSnapshot().users).toHaveLength(0);
    expect(env.removeChannel).toHaveBeenCalledTimes(1);

    // First retry fires after 2s backoff.
    await vi.advanceTimersByTimeAsync(1999);
    expect(env.createChannel).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(env.createChannel).toHaveBeenCalledTimes(2);

    // Second error backs off 4s.
    env.channels[1].triggerSubscribe("TIMED_OUT");
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(3999);
    expect(env.createChannel).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(env.createChannel).toHaveBeenCalledTimes(3);

    release();
  });

  it("serializes channel teardown before re-creating the fixed channel name (StrictMode / error recovery)", async () => {
    const env = createMockEnv({ asyncRemoveDelayMs: 50 });
    const store = createPresenceStore({
      createChannel: env.createChannel,
      removeChannel: env.removeChannel,
      now: () => Date.now(),
    });

    const release1 = store.retain(SAMPLE_PROFILE);
    env.channels[0].triggerSubscribe("SUBSCRIBED");
    // Release and immediately re-retain (React StrictMode double-mount).
    release1();
    const release2 = store.retain(SAMPLE_PROFILE);

    // Must not collide while removeChannel is still in flight.
    expect(env.channels).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(60);

    expect(env.removedChannels).toHaveLength(1);
    expect(env.channels).toHaveLength(2);
    env.channels[1].triggerSubscribe("SUBSCRIBED");
    expect(env.channels[1].trackMock).toHaveBeenCalledTimes(1);

    // On CHANNEL_ERROR, must skip untrack() and removeChannel() immediately.
    env.channels[1].triggerSubscribe("CHANNEL_ERROR");
    expect(env.channels[1].untrackMock).toHaveBeenCalledTimes(0);

    release2();
  });

  it("clears activeProfile when the last consumer releases so retain(null) does not reconnect as the old user", async () => {
    const env = createMockEnv();
    const store = createPresenceStore({
      createChannel: env.createChannel,
      removeChannel: env.removeChannel,
      now: () => Date.now(),
    });

    const release1 = store.retain(SAMPLE_PROFILE);
    release1();
    await Promise.resolve();

    const release2 = store.retain(null);
    await Promise.resolve();
    expect(env.createChannel).toHaveBeenCalledTimes(1);

    release2();
  });

  it("treats unexpected CLOSED status like CHANNEL_ERROR and schedules reconnect", async () => {
    const env = createMockEnv();
    const store = createPresenceStore({
      createChannel: env.createChannel,
      removeChannel: env.removeChannel,
      now: () => Date.now(),
    });

    const release = store.retain(SAMPLE_PROFILE);
    env.channels[0].triggerSubscribe("SUBSCRIBED");
    env.channels[0].triggerSync({
      u1: [{ v: 1, userId: "u1", displayName: "Juan Dela Cruz", avatarUrl: null, skillRating: 3.5, role: "player", status: "active" }],
    });
    expect(store.getSnapshot().isSynced).toBe(true);

    env.channels[0].triggerSubscribe("CLOSED");
    await Promise.resolve();
    expect(store.getSnapshot().isSynced).toBe(false);
    expect(store.getSnapshot().users).toHaveLength(0);

    await vi.advanceTimersByTimeAsync(2000);
    expect(env.channels).toHaveLength(2);

    release();
  });

  it("disconnects after extended idle and reconnects as active when user interacts again", async () => {
    const env = createMockEnv();
    const store = createPresenceStore({
      createChannel: env.createChannel,
      removeChannel: env.removeChannel,
      now: () => Date.now(),
    });

    const release = store.retain(SAMPLE_PROFILE);
    const ch1 = env.channels[0];
    ch1.triggerSubscribe("SUBSCRIBED");
    ch1.triggerSync({
      u1: [{ v: 1, userId: "u1", displayName: "Juan Dela Cruz", avatarUrl: null, skillRating: 3.5, role: "player", status: "active" }],
    });

    // After 5m -> idle, still connected.
    vi.advanceTimersByTime(PRESENCE_IDLE_MS);
    expect(ch1.trackMock).toHaveBeenCalledTimes(2);
    expect(ch1.trackMock.mock.calls[1][0].status).toBe("idle");
    expect(env.removeChannel).toHaveBeenCalledTimes(0);

    // After 10m more idle -> untracks and disconnects so user does not stay stuck as Idle forever.
    await vi.advanceTimersByTimeAsync(PRESENCE_IDLE_DISCONNECT_MS);
    expect(ch1.untrackMock).toHaveBeenCalledTimes(1);
    expect(env.removeChannel).toHaveBeenCalledTimes(1);
    expect(store.getSnapshot().isSynced).toBe(false);
    expect(store.getSnapshot().users).toHaveLength(0);

    // User interacts again -> reconnects on a fresh channel as active.
    store.handleUserActivity();
    await vi.advanceTimersByTimeAsync(0);
    expect(env.createChannel).toHaveBeenCalledTimes(2);
    env.channels[1].triggerSubscribe("SUBSCRIBED");
    expect(env.channels[1].trackMock).toHaveBeenCalledTimes(1);
    expect(env.channels[1].trackMock.mock.calls[0][0].status).toBe("active");

    release();
  });

  it("cancels idle disconnect if user becomes active before timeout", async () => {
    const env = createMockEnv();
    const store = createPresenceStore({
      createChannel: env.createChannel,
      removeChannel: env.removeChannel,
      now: () => Date.now(),
    });

    const release = store.retain(SAMPLE_PROFILE);
    const ch = env.channels[0];
    ch.triggerSubscribe("SUBSCRIBED");

    vi.advanceTimersByTime(PRESENCE_IDLE_MS);
    expect(ch.trackMock.mock.calls[1][0].status).toBe("idle");

    // Activity halfway through the idle disconnect window cancels disconnect.
    vi.advanceTimersByTime(PRESENCE_IDLE_DISCONNECT_MS / 2);
    store.handleUserActivity();
    vi.advanceTimersByTime(PRESENCE_IDLE_DISCONNECT_MS);
    expect(env.removeChannel).toHaveBeenCalledTimes(0);

    release();
  });

  it("does not connect when mounted in an initially hidden tab until it becomes visible", async () => {
    const env = createMockEnv();
    const store = createPresenceStore({
      createChannel: env.createChannel,
      removeChannel: env.removeChannel,
      now: () => Date.now(),
    });

    store.handleVisibilityChange(true, true);
    const release = store.retain(SAMPLE_PROFILE);
    await vi.advanceTimersByTimeAsync(PRESENCE_IDLE_MS);
    expect(env.createChannel).toHaveBeenCalledTimes(0);

    // Focusing the tab connects immediately.
    store.handleVisibilityChange(false);
    await vi.advanceTimersByTimeAsync(0);
    expect(env.createChannel).toHaveBeenCalledTimes(1);

    // Immediate hide (e.g. pagehide) tears down immediately without waiting 60s.
    env.channels[0].triggerSubscribe("SUBSCRIBED");
    store.handleVisibilityChange(true, true);
    await vi.advanceTimersByTimeAsync(0);
    expect(env.channels[0].untrackMock).toHaveBeenCalledTimes(1);
    expect(env.removeChannel).toHaveBeenCalledTimes(1);

    release();
  });
});
