import { describe, it, expect } from "vitest";
import {
  buildPresencePayload,
  countPresenceSummary,
  isSamePresencePayload,
  normalizePresenceState,
  PRESENCE_MAX_NAME_LENGTH,
  sortOnlineUsers,
  type OnlineUser,
} from "@/features/presence/utils/presenceUtils";

describe("presenceUtils", () => {
  it("builds a versioned payload and detects identical payloads", () => {
    const profile = {
      id: "u1",
      full_name: "Juan Dela Cruz",
      display_name: "Juan",
      avatar_url: "https://example.com/a.png",
      role: "player",
      skill_rating: 3.45,
    };
    const p1 = buildPresencePayload(profile, "active");
    const p2 = buildPresencePayload(profile, "active");
    const p3 = buildPresencePayload(profile, "idle");

    expect(p1).toEqual({
      v: 1,
      userId: "u1",
      displayName: "Juan Dela Cruz",
      avatarUrl: "https://example.com/a.png",
      skillRating: 3.45,
      role: "player",
      status: "active",
    });
    expect(isSamePresencePayload(p1, p2)).toBe(true);
    expect(isSamePresencePayload(p1, p3)).toBe(false);
    expect(isSamePresencePayload(null, p1)).toBe(false);
  });

  it("deduplicates multi-tab presence entries and prefers active over idle", () => {
    const raw = {
      u1: [
        { v: 1, userId: "u1", displayName: "Maria", avatarUrl: null, skillRating: 3.8, role: "player", status: "idle" },
        { v: 1, userId: "u1", displayName: "Maria", avatarUrl: null, skillRating: 3.8, role: "player", status: "active" },
      ],
      u2: [
        { v: 1, userId: "u2", displayName: "Carlo", avatarUrl: null, skillRating: 3.1, role: "player", status: "idle" },
        { v: 1, userId: "u2", displayName: "Carlo", avatarUrl: null, skillRating: 3.1, role: "player", status: "idle" },
      ],
    };

    const result = normalizePresenceState(raw);
    expect(result).toHaveLength(2);
    expect(result.find((u) => u.userId === "u1")?.status).toBe("active");
    expect(result.find((u) => u.userId === "u2")?.status).toBe("idle");
  });

  it("sanitizes untrusted/malformed payloads and drops entries without a valid userId", () => {
    const longName = "A".repeat(120);
    const raw = {
      "": [{ userId: "", displayName: "Ghost", status: "active" }],
      u1: [
        {
          userId: "u1",
          displayName: longName,
          avatarUrl: "javascript:alert(1)",
          skillRating: Number.POSITIVE_INFINITY,
          role: "superroot",
          status: "flying",
        },
      ],
      u2: [
        {
          userId: "u2",
          displayName: "  ",
          avatarUrl: "/icon-192.png",
          skillRating: 3.25,
          role: "admin",
          status: "active",
        },
      ],
    };

    const result = normalizePresenceState(raw);
    expect(result).toHaveLength(2);
    expect(result.find((u) => u.userId === "u1")).toEqual({
      userId: "u1",
      displayName: "A".repeat(PRESENCE_MAX_NAME_LENGTH),
      avatarUrl: null,
      skillRating: null,
      role: "player",
      status: "active",
    });
    expect(result.find((u) => u.userId === "u2")).toEqual({
      userId: "u2",
      displayName: "Employee",
      avatarUrl: "/icon-192.png",
      skillRating: 3.25,
      role: "admin",
      status: "active",
    });
  });

  it("rejects protocol-relative avatar URLs like // and /\\", () => {
    const raw = {
      u1: [{ userId: "u1", displayName: "A", avatarUrl: "//evil.example/p.png", status: "active" }],
      u2: [{ userId: "u2", displayName: "B", avatarUrl: "/\\evil.example/p.png", status: "active" }],
    };

    const result = normalizePresenceState(raw);
    expect(result.find((u) => u.userId === "u1")?.avatarUrl).toBeNull();
    expect(result.find((u) => u.userId === "u2")?.avatarUrl).toBeNull();
  });

  it("sorts active before idle, current user first within their group, then A-Z", () => {
    const users: OnlineUser[] = [
      { userId: "u3", displayName: "Zoe", avatarUrl: null, skillRating: 3, role: "player", status: "idle" },
      { userId: "u2", displayName: "Ben", avatarUrl: null, skillRating: 3, role: "player", status: "active" },
      { userId: "u1", displayName: "Ana", avatarUrl: null, skillRating: 3, role: "player", status: "active" },
      { userId: "me", displayName: "Mark", avatarUrl: null, skillRating: 3, role: "player", status: "active" },
      { userId: "u4", displayName: "carl", avatarUrl: null, skillRating: 3, role: "player", status: "idle" },
    ];

    expect(sortOnlineUsers(users, "me").map((u) => u.userId)).toEqual([
      "me",
      "u1",
      "u2",
      "u4",
      "u3",
    ]);
  });

  it("counts total, active, and idle users", () => {
    expect(
      countPresenceSummary([
        { status: "active" },
        { status: "idle" },
        { status: "active" },
      ])
    ).toEqual({ total: 3, active: 2, idle: 1 });
  });
});
