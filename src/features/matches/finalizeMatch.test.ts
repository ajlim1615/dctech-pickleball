import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/features/matches/utils/featureFlags", () => ({ FINISH_EARLY_ENABLED: true }));

const callNextUp = vi.fn();
const afterLineChange = vi.fn();
const rpc = vi.fn();
let matchRow: { status: string } = { status: "in_progress" };
let sessionDescription = "[ranked:false]";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/security/authGuard", () => ({
  requireAdminUser: async () => ({ context: { userId: "admin-1" } }),
}));
vi.mock("@/lib/security/rateLimit", () => ({
  checkRateLimit: () => ({ success: true }),
  RATE_LIMIT_CONFIGS: { MATCH_ACTIONS: {} },
}));
vi.mock("@/features/activity/server/logEvent", () => ({ recordSessionEvent: vi.fn() }));
vi.mock("@/features/queue/api/queueActions", () => ({ callNextUp }));
vi.mock("@/features/queue/server/afterLineChange", () => ({ afterLineChange }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          single: async () => ({
            data: { session_id: "s1", court_id: "c1", status: matchRow.status, sessions: { description: sessionDescription, status: "active" } },
          }),
        }),
      }),
    }),
    rpc,
  }),
}));

describe("finalizeMatch", () => {
  beforeEach(() => {
    callNextUp.mockReset();
    afterLineChange.mockReset();
    matchRow = { status: "in_progress" };
    sessionDescription = "[ranked:false]";
    rpc.mockReset().mockResolvedValue({ data: { success: true, session_id: "s1", court_id: "c1" }, error: null });
  });

  it("finalize_does_not_call_next: saving a result never starts the next game", async () => {
    const { finalizeMatch } = await import("@/features/matches/api/matchActions");
    const res = await finalizeMatch("00000000-0000-4000-8000-000000000001", 11, 5);
    expect(res, JSON.stringify(res)).toMatchObject({ success: true });
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc.mock.calls[0][0]).toBe("finish_match");
    expect(callNextUp).not.toHaveBeenCalled();
    expect(afterLineChange).toHaveBeenCalledWith("s1", ["/courts/c1/monitor"]);
  });

  it("normal finish still saves a deuce game past the target (16–14)", async () => {
    const { finalizeMatch } = await import("@/features/matches/api/matchActions");
    const res = await finalizeMatch("00000000-0000-4000-8000-000000000001", 16, 14);
    expect(res).toMatchObject({ success: true });
    expect(rpc.mock.calls[0][1]).toMatchObject({
      p_team_a_score: 16,
      p_team_b_score: 14,
      p_winning_team: "team_a",
      p_finish_reason: "normal",
    });
  });

  it("normal finish still rejects an unfinished score", async () => {
    const { finalizeMatch } = await import("@/features/matches/api/matchActions");
    const res = await finalizeMatch("00000000-0000-4000-8000-000000000001", 7, 6);
    expect(res).toEqual({ error: "7-6 is not a finished game. This session plays to 11, win by 2." });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("early finish saves the typed scores and the higher side wins", async () => {
    const { finalizeMatch } = await import("@/features/matches/api/matchActions");
    const res = await finalizeMatch("00000000-0000-4000-8000-000000000001", 7, 6, { finishEarly: true });
    expect(res).toMatchObject({ success: true });
    expect(rpc.mock.calls[0][1]).toMatchObject({
      p_team_a_score: 7,
      p_team_b_score: 6,
      p_winning_team: "team_a",
      p_finish_reason: "admin_early",
    });
  });

  it("early finish ignores a winner that disagrees with the score", async () => {
    const { finalizeMatch } = await import("@/features/matches/api/matchActions");
    await finalizeMatch("00000000-0000-4000-8000-000000000001", 3, 9, { finishEarly: true, winner: "A" });
    expect(rpc.mock.calls[0][1]).toMatchObject({ p_winning_team: "team_b", p_team_a_score: 3, p_team_b_score: 9 });
  });

  it("early finish is rejected on ranked sessions and nothing is saved", async () => {
    sessionDescription = "[ranked:true]";
    const { finalizeMatch } = await import("@/features/matches/api/matchActions");
    const res = await finalizeMatch("00000000-0000-4000-8000-000000000001", 7, 6, { finishEarly: true });
    expect(res).toEqual({ error: "Finish game is not available on ranked sessions." });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("early finish rejects a tie and a 1–0 in a points session", async () => {
    const { finalizeMatch } = await import("@/features/matches/api/matchActions");
    expect(await finalizeMatch("00000000-0000-4000-8000-000000000001", 6, 6, { finishEarly: true })).toEqual({
      error: "Scores are tied. Change the score before finishing.",
    });
    expect(await finalizeMatch("00000000-0000-4000-8000-000000000001", 1, 0, { finishEarly: true })).toEqual({
      error: "A 1–0 score is only for win/loss sessions. Enter the real points.",
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("a game already saved (double tap or second admin) gets 'already saved'", async () => {
    matchRow = { status: "completed" };
    const { finalizeMatch } = await import("@/features/matches/api/matchActions");
    const res = await finalizeMatch("00000000-0000-4000-8000-000000000001", 7, 6, { finishEarly: true });
    expect(res).toEqual({ error: "This game was already saved." });
    expect(rpc).not.toHaveBeenCalled();
  });
});
