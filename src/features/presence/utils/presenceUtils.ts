export type PresenceStatus = "active" | "idle";
export type PresenceRole = "player" | "admin";

export interface PresencePayload {
  v: 1;
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  skillRating: number | null;
  role: PresenceRole;
  status: PresenceStatus;
}

export interface OnlineUser {
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  skillRating: number | null;
  role: PresenceRole;
  status: PresenceStatus;
}

export interface PresenceSummary {
  total: number;
  active: number;
  idle: number;
}

export const PRESENCE_CHANNEL_NAME = "club-presence:global";
export const PRESENCE_HIDDEN_DISCONNECT_MS = 60_000;
export const PRESENCE_IDLE_MS = 5 * 60 * 1000;
export const PRESENCE_IDLE_DISCONNECT_MS = 10 * 60 * 1000;
export const PRESENCE_TRACK_COOLDOWN_MS = 15_000;
export const PRESENCE_MAX_NAME_LENGTH = 80;

const DEFAULT_DISPLAY_NAME = "Employee";

function sanitizeDisplayName(raw: unknown): string {
  if (typeof raw !== "string") return DEFAULT_DISPLAY_NAME;
  const trimmed = raw.trim();
  if (!trimmed) return DEFAULT_DISPLAY_NAME;
  return trimmed.slice(0, PRESENCE_MAX_NAME_LENGTH);
}

function sanitizeAvatarUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (
    trimmed.startsWith("https://") ||
    (trimmed.startsWith("/") &&
      !trimmed.startsWith("//") &&
      !trimmed.startsWith("/\\"))
  ) {
    return trimmed;
  }
  return null;
}

function sanitizeSkillRating(raw: unknown): number | null {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return null;
  return raw;
}

function sanitizeRole(raw: unknown): PresenceRole {
  return raw === "admin" ? "admin" : "player";
}

function sanitizeStatus(raw: unknown): PresenceStatus {
  return raw === "idle" ? "idle" : "active";
}

export function buildPresencePayload(
  profile: {
    id: string;
    full_name: string | null;
    display_name: string | null;
    avatar_url: string | null;
    role: string;
    skill_rating: number;
  },
  status: PresenceStatus
): PresencePayload {
  return {
    v: 1,
    userId: profile.id,
    displayName: sanitizeDisplayName(profile.full_name || profile.display_name),
    avatarUrl: sanitizeAvatarUrl(profile.avatar_url),
    skillRating: sanitizeSkillRating(profile.skill_rating),
    role: sanitizeRole(profile.role),
    status: sanitizeStatus(status),
  };
}

export function isSamePresencePayload(
  a: PresencePayload | null,
  b: PresencePayload | null
): boolean {
  if (!a || !b) return false;
  return (
    a.v === b.v &&
    a.userId === b.userId &&
    a.displayName === b.displayName &&
    a.avatarUrl === b.avatarUrl &&
    a.skillRating === b.skillRating &&
    a.role === b.role &&
    a.status === b.status
  );
}

export function normalizePresenceState(
  rawState: Record<string, ReadonlyArray<Record<string, unknown>>>
): OnlineUser[] {
  const byUserId = new Map<string, OnlineUser>();

  for (const [key, entries] of Object.entries(rawState)) {
    if (!Array.isArray(entries)) continue;
    for (const entry of entries) {
      if (!entry || typeof entry !== "object") continue;

      const rawId =
        typeof entry.userId === "string" && entry.userId.trim()
          ? entry.userId.trim()
          : key.trim();
      if (!rawId) continue;

      const next: OnlineUser = {
        userId: rawId,
        displayName: sanitizeDisplayName(entry.displayName),
        avatarUrl: sanitizeAvatarUrl(entry.avatarUrl),
        skillRating: sanitizeSkillRating(entry.skillRating),
        role: sanitizeRole(entry.role),
        status: sanitizeStatus(entry.status),
      };

      const existing = byUserId.get(rawId);
      if (!existing) {
        byUserId.set(rawId, next);
      } else if (existing.status === "idle" && next.status === "active") {
        // Active tab always takes precedence over an idle tab for the same user.
        byUserId.set(rawId, next);
      }
    }
  }

  return Array.from(byUserId.values());
}

export function sortOnlineUsers(
  users: ReadonlyArray<OnlineUser>,
  currentUserId: string | null
): OnlineUser[] {
  return [...users].sort((a, b) => {
    if (a.status !== b.status) {
      return a.status === "active" ? -1 : 1;
    }
    if (currentUserId) {
      const aIsMe = a.userId === currentUserId;
      const bIsMe = b.userId === currentUserId;
      if (aIsMe !== bIsMe) return aIsMe ? -1 : 1;
    }
    return a.displayName.localeCompare(b.displayName, undefined, {
      sensitivity: "base",
    });
  });
}

export function countPresenceSummary(
  users: ReadonlyArray<Pick<OnlineUser, "status">>
): PresenceSummary {
  let active = 0;
  let idle = 0;
  for (const user of users) {
    if (user.status === "active") active += 1;
    else idle += 1;
  }
  return { total: active + idle, active, idle };
}
