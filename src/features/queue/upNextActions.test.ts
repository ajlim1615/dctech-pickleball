import { describe, it, expect, vi, beforeEach } from "vitest";

const rpc = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
// Outside a request there is no "after the response"; run the deferred card rebuild now.
vi.mock("next/server", () => ({ after: (cb: () => unknown) => void cb() }));
vi.mock("@/lib/security/authGuard", () => ({ requireAdminUser: async () => ({ context: { userId: "admin-1" } }) }));
vi.mock("@/features/activity/server/logEvent", () => ({ recordSessionEvent: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    rpc,
    // refreshUpNext reads the session; an inactive one stops it early.
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { status: "completed" } }) }) }) }),
  }),
}));

describe("saveUpNextCard", () => {
  beforeEach(() => rpc.mockReset().mockResolvedValue({ data: { card_id: "k1", unpaired: [] }, error: null }));

  it("keeps a court-bound card on its court when edited", async () => {
    const { saveUpNextCard } = await import("@/features/queue/api/upNextActions");
    await saveUpNextCard("s1", "k1", ["a"], ["b"], "court-3");
    expect(rpc).toHaveBeenCalledWith("save_up_next_card", expect.objectContaining({ p_target_court_id: "court-3" }));
  });
});

describe("gameStartDetails", () => {
  it("records source and card for a card start", async () => {
    const { gameStartDetails } = await import("@/features/queue/upNext/types");
    expect(gameStartDetails("card", { id: "k1", isAuto: true })).toEqual({ source: "card", cardId: "k1", cardAuto: true });
    expect(gameStartDetails("fill", { id: "k2", isAuto: false })).toEqual({ source: "fill", cardId: "k2", cardAuto: false });
  });
  it("has no card for a chosen or call-next start", async () => {
    const { gameStartDetails } = await import("@/features/queue/upNext/types");
    expect(gameStartDetails("chosen", null)).toEqual({ source: "chosen", cardId: null, cardAuto: null });
    expect(gameStartDetails("call_next", null)).toEqual({ source: "call_next", cardId: null, cardAuto: null });
  });
});
