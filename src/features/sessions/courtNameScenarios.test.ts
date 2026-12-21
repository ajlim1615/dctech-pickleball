import { beforeEach, describe, expect, it, vi } from "vitest";
import { applyLiveCourtNames, applySessionCourtNames, courtNameInSession, parseSessionMetadata } from "@/lib/utils";

// The real save actions run against this small in-memory stand-in for the database.
type Row = Record<string, unknown>;
let db: Record<string, Row[]>;
let sessionReadError: { code: string; message: string } | null = null;
let nextId = 1;

function table(name: string) {
  let op: "select" | "insert" | "update" | "delete" = "select";
  let payload: Row | Row[] = {};
  let head = false;
  let sort: string | null = null;
  let max = Infinity;
  const filters: ((r: Row) => boolean)[] = [];
  const run = () => {
    const rows = (db[name] ??= []);
    if (op === "insert") {
      const added = [payload].flat().map((r) => ({ id: `${name}-${nextId++}`, created_at: "2000-01-01", ...r }));
      rows.push(...added);
      return { data: added, error: null, count: added.length };
    }
    const hit = rows.filter((r) => filters.every((f) => f(r)));
    if (op === "update") hit.forEach((r) => Object.assign(r, payload));
    if (op === "delete") db[name] = rows.filter((r) => !hit.includes(r));
    const key = sort;
    const out = (key ? hit.toSorted((a, b) => Number(a[key]) - Number(b[key])) : hit).slice(0, max);
    return { data: head ? null : structuredClone(out), error: null, count: hit.length };
  };
  const one = (strict: boolean) => {
    if (name === "sessions" && sessionReadError) return { data: null, error: sessionReadError };
    const row = run().data?.[0] ?? null;
    return { data: row, error: strict && !row ? { code: "PGRST116", message: "no rows" } : null };
  };
  const q = {
    select: (_c?: string, o?: { head?: boolean }) => ((head = !!o?.head), q),
    insert: (p: Row | Row[]) => ((op = "insert"), (payload = p), q),
    update: (p: Row) => ((op = "update"), (payload = p), q),
    delete: () => ((op = "delete"), q),
    eq: (k: string, v: unknown) => (filters.push((r) => r[k] === v), q),
    neq: (k: string, v: unknown) => (filters.push((r) => r[k] !== v), q),
    gte: (k: string, v: string) => (filters.push((r) => String(r[k]) >= v), q),
    in: (k: string, v: unknown[]) => (filters.push((r) => v.includes(r[k])), q),
    order: (k: string) => ((sort = k), q),
    limit: (n: number) => ((max = n), q),
    maybeSingle: async () => one(false),
    single: async () => one(true),
    then: (ok: (v: unknown) => unknown, no: (e: unknown) => unknown) => Promise.resolve().then(run).then(ok, no),
  };
  return q;
}

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/server", () => ({ after: vi.fn() }));
vi.mock("@/lib/security/authGuard", () => ({
  requireAdminUser: async () => ({ context: { userId: "admin-1" } }),
  requireSystemAdmin: async () => ({ context: { userId: "admin-1" } }),
  isRootSystemAdmin: () => false,
}));
vi.mock("@/features/activity/server/logEvent", () => ({
  recordSessionEvent: vi.fn(),
  logSessionEvent: vi.fn(),
  resolveSessionCourtName: vi.fn(),
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ from: table }) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ from: table }) }));

import { createSession, getSessionById, updateSessionStatus } from "@/features/sessions/api/sessionActions";
import { editSession, removeSessionCourt, setRentedCourtCount, updateSessionCourtCount, updateSessionCourtName } from "@/features/admin/api/adminActions";
import { getMatchesList } from "@/features/matches/api/matchActions";

const court = (slot: number, name: string, extra: Row = {}): Row => ({
  id: `c${slot}`, name, sort_order: slot, status: "available", current_match_id: null, ...extra,
});
const session = (description: string, status = "scheduled"): Row => ({
  id: "s1", title: "Open Play", status, description, start_time: "2026-12-21T11:00:00Z",
});
function form(count: number, names?: string[]) {
  const fd = new FormData();
  const base = {
    title: "Open Play", startTime: "2026-12-21T19:00", endTime: "2026-12-21T22:00", isRanked: "false",
    description: "Fun night", courtCount: String(count),
  };
  for (const [k, v] of Object.entries(base)) fd.set(k, v);
  names?.forEach((n, i) => fd.set(`courtName_${i + 1}`, n));
  return fd;
}
const saved = () => parseSessionMetadata(db.sessions[0].description as string);
/** What every screen shows, in order. */
const shown = () =>
  applySessionCourtNames(
    db.courts.toSorted((a, b) => Number(a.sort_order) - Number(b.sort_order)) as { name: string; sort_order: number }[],
    saved().courtNames
  ).map((c) => c.name);

beforeEach(() => {
  sessionReadError = null;
  // The arena as it really is: its rows are out of order.
  db = { sessions: [], courts: [court(1, "Court 3"), court(2, "Court 2")], matches: [] };
});

describe("creating a session", () => {
  it("saves the typed names and fills blanks in order", async () => {
    expect(await createSession(form(3, ["Center", "", ""]))).toEqual({ success: true });
    expect(saved().courtNames).toEqual({ "1": "Center", "2": "Court 2", "3": "Court 3" });
    expect(saved()).toMatchObject({ courtCount: 3, isRanked: false, cleanDescription: "Fun night" });
  });

  it("refuses two courts with one name, including a blank that becomes that name", async () => {
    expect(await createSession(form(2, ["Center", "center"]))).toHaveProperty("error");
    expect(await createSession(form(2, ["Court 2", ""]))).toHaveProperty("error");
    expect(db.sessions).toHaveLength(0);
  });

  it("keeps an emoji at the length limit whole", async () => {
    expect(await createSession(form(2, ["x".repeat(49) + "🏓🏓", ""]))).toEqual({ success: true });
    expect(saved().courtNames["1"]).toBe("x".repeat(49) + "🏓");
  });

  it("does not touch the courts in use now", async () => {
    await createSession(form(5, ["A", "B", "C", "D", "E"]));
    expect(db.courts).toHaveLength(2);
  });
});

describe("starting a session", () => {
  it.each([1, 2, 4])("shows its names in order on %i courts", async (count) => {
    await createSession(form(count, Array(count).fill("")));
    db.sessions[0].status = "completed"; // skip the starting line (tested elsewhere); reopen
    const res = await updateSessionStatus(db.sessions[0].id as string, "active");
    expect(res).toEqual({ success: true });
    expect(shown()).toEqual(Array.from({ length: count }, (_, i) => `Court ${i + 1}`));
  });

  it("an older session without names never gets two courts with the same name", async () => {
    db.sessions = [session("[courts:4]", "active")];
    await setRentedCourtCount(4);
    expect(new Set(shown()).size).toBe(4);
  });
});

describe("the real courts while a session is live", () => {
  const rows = () => db.courts.toSorted((a, b) => Number(a.sort_order) - Number(b.sort_order)).map((c) => c.name);

  it("an older session without names starts as Court 1, Court 2, and keeps those names", async () => {
    db.sessions = [session("[courts:2]", "completed")];
    await updateSessionStatus("s1", "active");
    expect(rows()).toEqual(["Court 1", "Court 2"]);
    expect(saved().courtNames).toEqual({ "1": "Court 1", "2": "Court 2" });
  });

  it("carry a rename, a swap of names, and an added court", async () => {
    db.sessions = [session("[courts:2]", "active")];
    await updateSessionCourtName("s1", 1, "Center");
    expect(rows()).toEqual(["Center", "Court 2"]);
    await editSession("s1", form(2, ["Court 2", "Center"]));
    expect(rows()).toEqual(["Court 2", "Center"]);
    await updateSessionCourtCount("s1", 3, "VIP");
    expect(rows()).toEqual(["Court 2", "Center", "VIP"]);
  });

  it("are left alone when a session that isn't live is renamed", async () => {
    db.sessions = [session("[courts:2]")];
    await updateSessionCourtName("s1", 1, "Center");
    expect(rows()).toEqual(["Court 3", "Court 2"]);
    expect(saved().courtNames).toEqual({ "1": "Center" });
  });
});

describe("an open screen", () => {
  const loaded = [{ id: "a", name: "Court 8", sort_order: 1 }, { id: "b", name: "Court 2", sort_order: 2 }];
  const names = { "1": "Court 8", "2": "Center" };

  it("shows a rename that arrives after it loaded", () => {
    const live = [{ ...loaded[0], name: "Court 7" }, loaded[1], { id: "c", name: "VIP", sort_order: 3 }];
    expect(applyLiveCourtNames(live, loaded, names).map((c) => c.name)).toEqual(["Court 7", "Center", "VIP"]);
  });

  it("keeps each court's name when one before it is removed", () => {
    expect(applyLiveCourtNames([{ ...loaded[1], sort_order: 1 }], loaded, names).map((c) => c.name)).toEqual(["Center"]);
  });

  it("otherwise uses the session's names", () => {
    expect(applyLiveCourtNames(loaded, loaded, names).map((c) => c.name)).toEqual(["Court 8", "Center"]);
  });
});

describe("editing a session", () => {
  it("updates names, and an old open form that sends none keeps them", async () => {
    db.sessions = [session("[courts:2] [court_names:%7B%221%22%3A%22Court%208%22%7D]")];
    await editSession("s1", form(2));
    expect(saved().courtNames).toEqual({ "1": "Court 8" });
    await editSession("s1", form(2, ["Court 8", "Court 9"]));
    expect(saved().courtNames).toEqual({ "1": "Court 8", "2": "Court 9" });
    expect(saved().cleanDescription).toBe("Fun night");
  });

  it("refuses duplicates without changing anything", async () => {
    db.sessions = [session("[courts:2]")];
    expect(await editSession("s1", form(2, ["A", "A"]))).toHaveProperty("error");
    expect(db.sessions[0].description).toBe("[courts:2]");
  });

  it("live: adds a court under its typed name", async () => {
    db.sessions = [session("[courts:2]", "active")];
    expect(await editSession("s1", form(3, ["A", "B", "C"]))).toEqual({ success: true });
    expect(shown()).toEqual(["A", "B", "C"]);
  });

  it("live: a busy court stays, and the saved count and names stay true", async () => {
    db.sessions = [session("[courts:3] [court_names:%7B%223%22%3A%22Center%22%7D]", "active")];
    db.courts.push(court(3, "Court 1", { status: "occupied", current_match_id: "m1" }));
    const res = await editSession("s1", form(2, ["A", "B"]));
    expect(res).toMatchObject({ success: true, warning: expect.stringContaining("Center has a game in play") });
    expect(saved().courtCount).toBe(3);
    expect(shown()).toEqual(["A", "B", "Center"]);
  });
});

describe("removing and adding courts while live", () => {
  it("names follow their court, and a court added back is not a duplicate", async () => {
    db.sessions = [session("", "active")];
    await editSession("s1", form(3, ["", "", ""]));
    const second = db.courts.find((c) => c.sort_order === 2)!.id as string;
    expect(await removeSessionCourt("s1", second)).toMatchObject({ success: true });
    expect(shown()).toEqual(["Court 1", "Court 3"]);
    await setRentedCourtCount(3);
    expect(shown()).toEqual(["Court 1", "Court 3", "Court 2"]);
  });

  it("names the busy court the way the screen does", async () => {
    db.sessions = [session("[court_names:%7B%221%22%3A%22Center%22%7D]", "active")];
    db.courts[0].status = "occupied";
    expect(await removeSessionCourt("s1", "c1")).toEqual({ error: "Center has a game in play. Finish it first." });
  });
});

describe("results", () => {
  it("use the name the game's own session gave the court", async () => {
    db.sessions = [session("[court_names:%7B%221%22%3A%22Center%22%7D]", "completed")];
    db.matches = [
      { id: "m1", session_id: "s1", court: { name: "Court 3", sort_order: 1 } },
      { id: "m2", session_id: null, court: { name: "Court 3", sort_order: 1 } },
      { id: "m3", session_id: "s1", court: null },
      { id: "m4", session_id: "s1", court: null },
    ];
    // m3 was played on a court that was removed later; the activity log kept its name.
    db.session_events = [{ match_id: "m3", details: { courtName: "Court 9" }, created_at: "1" }];
    const names = (await getMatchesList()).map((m) => (m.court as { name: string } | null)?.name);
    expect(names).toEqual(["Center", "Court 3", "Court 9", undefined]);
  });

  it("falls back to the court's own name", () => {
    expect(courtNameInSession({ name: "Court 3", sort_order: 1 }, null)).toBe("Court 3");
    // Last night's name on the row must not show up in an older session.
    expect(courtNameInSession({ name: "Center", sort_order: 2 }, "[courts:2]")).toBe("Court 2");
    expect(courtNameInSession({ name: "Court 3", sort_order: null }, "[court_names:%7B%221%22%3A%22X%22%7D]")).toBe("Court 3");
  });
});

describe("opening a session link", () => {
  it("is not found for a missing or malformed id", async () => {
    expect(await getSessionById("nope")).toBeNull();
    sessionReadError = { code: "22P02", message: "invalid input syntax for type uuid" };
    expect(await getSessionById("nope")).toBeNull();
  });

  it("is an error, not a deleted session, when the connection fails", async () => {
    sessionReadError = { code: "", message: "fetch failed" };
    await expect(getSessionById("s1")).rejects.toThrow();
    sessionReadError = { code: "57014", message: "timeout" };
    await expect(getSessionById("s1")).rejects.toThrow();
  });
});
