import { describe, it, expect, vi } from "vitest";
import { logSessionEvent, recordSessionEvent, type SupabaseLike } from "@/features/activity/server/logEvent";

function fakeClient(result: () => Promise<{ error: { message: string } | null }>) {
  const rows: object[] = [];
  const client: SupabaseLike = {
    from: () => ({
      insert: (row: object) => {
        rows.push(row);
        return result();
      },
    }),
  };
  return { client, rows };
}

describe("logSessionEvent", () => {
  it("inserts one row with the mapped columns", async () => {
    const { client, rows } = fakeClient(async () => ({ error: null }));
    await logSessionEvent(client, { sessionId: "s1", type: "break_started", actorId: "p1", actorRole: "self" });
    expect(rows).toEqual([
      {
        session_id: "s1",
        type: "break_started",
        actor_id: "p1",
        actor_role: "self",
        subject_ids: [],
        court_id: null,
        match_id: null,
        details: {},
      },
    ]);
  });

  it("resolves when the insert returns an error", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { client } = fakeClient(async () => ({ error: { message: "relation does not exist" } }));
    await expect(
      logSessionEvent(client, { sessionId: "s1", type: "checked_in", actorId: "p1", actorRole: "self" })
    ).resolves.toBeUndefined();
    spy.mockRestore();
  });

  it("resolves when the insert throws", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { client } = fakeClient(async () => {
      throw new Error("network down");
    });
    await expect(
      logSessionEvent(client, { sessionId: null, type: "court_closed", actorId: "a1", actorRole: "admin" })
    ).resolves.toBeUndefined();
    spy.mockRestore();
  });
});

describe("recordSessionEvent", () => {
  it("writes nothing until the scheduled callback runs", async () => {
    const { client, rows } = fakeClient(async () => ({ error: null }));
    let scheduled: (() => Promise<void>) | null = null;
    recordSessionEvent(
      { sessionId: "s1", type: "left_queue", actorId: "p1", actorRole: "self" },
      { schedule: (cb) => { scheduled = cb; }, client: () => client }
    );
    expect(rows).toHaveLength(0);
    await scheduled!();
    expect(rows).toHaveLength(1);
  });

  it("builds the event lazily and skips it when the builder returns null", async () => {
    const { client, rows } = fakeClient(async () => ({ error: null }));
    const callbacks: (() => Promise<void>)[] = [];
    const deps = { schedule: (cb: () => Promise<void>) => { callbacks.push(cb); }, client: () => client };
    recordSessionEvent(async () => ({ sessionId: "s1", type: "game_result", actorId: "a1", actorRole: "admin" }), deps);
    recordSessionEvent(async () => null, deps);
    for (const cb of callbacks) await cb();
    expect(rows).toHaveLength(1);
  });

  it("never throws when building the event fails", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { client } = fakeClient(async () => ({ error: null }));
    let scheduled: (() => Promise<void>) | null = null;
    recordSessionEvent(
      async () => {
        throw new Error("lookup failed");
      },
      { schedule: (cb) => { scheduled = cb; }, client: () => client }
    );
    await expect(scheduled!()).resolves.toBeUndefined();
    spy.mockRestore();
  });
});

describe("startFailureCode", () => {
  it("maps a transport error, a rejection code, and skips not_admin and success", async () => {
    const { startFailureCode } = await import("@/features/activity/server/logEvent");
    expect(startFailureCode({ message: "boom" }, null)).toBe("rpc_error");
    expect(startFailureCode(null, { error: "court_busy" })).toBe("court_busy");
    expect(startFailureCode(null, { error: "not_admin" })).toBeNull();
    expect(startFailureCode(null, { match_id: "m1" })).toBeNull();
  });
});
