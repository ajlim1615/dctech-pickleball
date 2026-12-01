# Online & Active Presence Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add free-tier-safe, real-time online and active/idle presence across DCTECH Pickleball using a single shared Supabase Realtime Presence channel per browser tab, surfaced in the Navbar pill + popover, Floating Chatbox header, and live player lists.

**Architecture:**
- **Pure Domain Layer (`src/features/presence/utils/presenceUtils.ts`):** Transport-agnostic types (`PresenceStatus`, `OnlineUser`, `PresencePayload`), versioned (`v: 1`) payload builder/equality check, defensive client-payload sanitization, multi-tab deduplication (`active` wins over `idle`), deterministic sorting, and count summaries.
- **Singleton Presence Store (`src/features/presence/hooks/useOnlinePresence.ts`):** Reference-counted module-level controller backed by `useSyncExternalStore`, using a monotonic generation token and serialized `untrack() → removeChannel()` teardown to prevent StrictMode/reconnect collisions on the shared `club-presence:global` channel. Exposes granular selectors (`useOnlinePresence`, `useOnlineCount`, `useUserPresenceStatus`) so large views like `SessionDetailView` never re-render on club-wide presence churn.
- **UI Surfaces:** Accessible `OnlineUsersPill` in `Navbar.tsx`, integer-only online count badge in `FloatingChatbox.tsx`, optional `presenceStatus` dot on `PlayerAvatar.tsx`, and a leaf `LivePlayerAvatar` wrapper wired into live session rosters (`SessionDetailView.tsx`, `SessionLeaderboard.tsx`).

**Tech Stack:** Next.js 16 (App Router), React 19 (`useSyncExternalStore`), TypeScript, Tailwind CSS v4, `@supabase/supabase-js` Realtime Presence, Lucide React, Vitest.

**Spec:** [docs/superpowers/specs/2026-12-01-online-presence-design.md](../specs/2026-12-01-online-presence-design.md)

## Global Constraints

- Zero database migrations, zero Postgres reads/writes, zero Vercel Function invocations, and zero new npm dependencies.
- Single fixed channel name per tab: `PRESENCE_CHANNEL_NAME = "club-presence:global"` on the existing singleton browser client (`src/lib/supabase/client.ts`).
- Only connects for authenticated users on non-auth routes (never on `/login` or `/set-password`). Must explicitly `untrack()` and tear down on sign-out.
- Hidden-tab disconnect timer: `PRESENCE_HIDDEN_DISCONNECT_MS = 60_000` (60s); visible-tab idle timer: `PRESENCE_IDLE_MS = 5 * 60 * 1000` (5 min); non-initial track cooldown: `PRESENCE_TRACK_COOLDOWN_MS = 15_000` (15s).
- Presence payloads are client-authored and strictly non-authoritative UI metadata; every field must be defensively validated/clamped in `normalizePresenceState`.
- On `CHANNEL_ERROR` or `TIMED_OUT`, silently degrade (`isSynced: false`, hide online UI) with bounded exponential backoff (max 60s) — never show error banners or retry-storm.
- Do **not** add presence dots to historical `ActivityFeed.tsx` rows or historical match cards in `SessionLeaderboard.tsx`.
- Every `PlayerAvatar` caller that omits `presenceStatus` must render identically to before.

## Review Focus

1. **Multi-tab deduplication & precedence:** A user with 2 tabs open—one `"active"` and one `"idle"`—must appear once in the online list with status `"active"`, and fall back to `"idle"` only when all tabs are `"idle"`. Pinned in Task 1.
2. **Malformed or spoofed presence payloads:** Missing `userId`, oversized `displayName` (> 80 chars), `javascript:` `avatarUrl`, `NaN`/`Infinity` `skillRating`, or unknown `role`/`status` values must be safely sanitized or dropped without throwing. Pinned in Task 1.
3. **Channel teardown & StrictMode race:** Rapid mount → unmount → remount, tab hide/show before the 60s timer fires, or sign-out immediately followed by sign-in must not leave duplicate channels or stale callbacks mutating store state. Pinned in Task 2.
4. **Silent degradation on channel failure & track throttling:** `CHANNEL_ERROR` / `TIMED_OUT` must flip `isSynced` to `false` and clear stale users; repeated idle/active toggles within 15s must not burst `channel.track()` calls. Pinned in Task 2.
5. **Isolated re-renders & safe avatar styling:** `PlayerAvatar` without `presenceStatus` preserves forwarded `className` (e.g. `ring-2` in stacked `ActivityFeed` avatars), and `LivePlayerAvatar` subscribes only to its own `playerId`'s status primitive. Pinned in Task 2 and Task 3.

---

### Task 1: Pure presence domain types, sanitization, deduplication, and sorting

**Files:**
- Create: `src/features/presence/utils/presenceUtils.ts`
- Test: `src/features/presence/presenceUtils.test.ts`

**Interfaces:**
- Produces in `src/features/presence/utils/presenceUtils.ts`:
  ```ts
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
  export const PRESENCE_TRACK_COOLDOWN_MS = 15_000;
  export const PRESENCE_MAX_NAME_LENGTH = 80;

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
  ): PresencePayload;

  export function isSamePresencePayload(
    a: PresencePayload | null,
    b: PresencePayload | null
  ): boolean;

  export function normalizePresenceState(
    rawState: Record<string, ReadonlyArray<Record<string, unknown>>>
  ): OnlineUser[];

  export function sortOnlineUsers(
    users: ReadonlyArray<OnlineUser>,
    currentUserId: string | null
  ): OnlineUser[];

  export function countPresenceSummary(
    users: ReadonlyArray<Pick<OnlineUser, "status">>
  ): PresenceSummary;
  ```

- [ ] **Step 1: Write failing tests in `src/features/presence/presenceUtils.test.ts`**

```ts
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/features/presence/presenceUtils.test.ts`
Expected: FAIL because `@/features/presence/utils/presenceUtils` does not exist.

- [ ] **Step 3: Implement `src/features/presence/utils/presenceUtils.ts`**

Implement all exported constants, types, and functions matching the Interfaces block:
- `sanitizeAvatarUrl`: allow only trimmed strings starting with `"https://"` or `"/"` (reject `javascript:`, `data:`, `http:`, etc.).
- `normalizePresenceState`: iterate `Object.entries(rawState)`, resolve `userId` from `entry.userId` (falling back to the presence key if non-empty trimmed string), clamp `displayName` to `PRESENCE_MAX_NAME_LENGTH` (default `"Employee"` if blank), allowlist `role` (`"admin"` else `"player"`) and `status` (`"idle"` else `"active"`), require `Number.isFinite(skillRating)`, and merge duplicate `userId` entries so `"active"` always beats `"idle"`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/features/presence/presenceUtils.test.ts`
Expected: PASS (all 5 tests green).

- [ ] **Step 5: Commit**

```bash
git add src/features/presence/utils/presenceUtils.ts src/features/presence/presenceUtils.test.ts
git commit -m "feat(presence): add pure presence sanitization, deduplication, and sorting utils"
```

---

### Task 2: Singleton Presence store controller & granular selector hooks

**Files:**
- Create: `src/features/presence/hooks/useOnlinePresence.ts`
- Test: `src/features/presence/presenceStore.test.ts`

**Interfaces:**
- Consumes from Task 1 (`@/features/presence/utils/presenceUtils`):
  - `PresenceStatus`, `PresencePayload`, `OnlineUser`, `PRESENCE_CHANNEL_NAME`, `PRESENCE_HIDDEN_DISCONNECT_MS`, `PRESENCE_IDLE_MS`, `PRESENCE_TRACK_COOLDOWN_MS`, `buildPresencePayload`, `isSamePresencePayload`, `normalizePresenceState`, `sortOnlineUsers`, `countPresenceSummary`.
- Consumes from existing codebase:
  - `useClientUserProfile`, `type ClientUserProfile` from `@/hooks/useClientUserProfile`
  - `createClient` from `@/lib/supabase/client`
- Produces in `src/features/presence/hooks/useOnlinePresence.ts`:
  ```ts
  export interface OnlinePresenceSnapshot {
    users: OnlineUser[];
    byUserId: ReadonlyMap<string, OnlineUser>;
    totalCount: number;
    activeCount: number;
    idleCount: number;
    isSynced: boolean;
  }

  export interface PresenceStoreController {
    getSnapshot: () => OnlinePresenceSnapshot;
    subscribe: (listener: () => void) => () => void;
    retain: (profile: ClientUserProfile | null) => () => void;
    updateProfile: (profile: ClientUserProfile | null) => void;
    handleVisibilityChange: (hidden: boolean) => void;
    handleUserActivity: () => void;
  }

  /** Injectable factory used by unit tests and the default browser singleton. */
  export function createPresenceStore(deps: {
    createChannel: (
      name: string,
      presenceKey: string
    ) => {
      on: (event: "presence", filter: { event: "sync" }, cb: () => void) => unknown;
      subscribe: (cb: (status: string) => void) => unknown;
      track: (payload: PresencePayload) => Promise<unknown>;
      untrack: () => Promise<unknown>;
      presenceState: () => Record<string, ReadonlyArray<Record<string, unknown>>>;
    };
    removeChannel: (channel: unknown) => Promise<unknown>;
    now?: () => number;
  }): PresenceStoreController;

  /** Full online list + counts (use in OnlineUsersPill). */
  export function useOnlinePresence(enabled?: boolean): OnlinePresenceSnapshot;

  /** Primitive count + synced flag (re-renders only when count or synced changes). */
  export function useOnlineCount(enabled?: boolean): {
    totalCount: number;
    isSynced: boolean;
  };

  /** Single-user status primitive (re-renders only when that user's status changes). */
  export function useUserPresenceStatus(
    userId: string | null | undefined,
    enabled?: boolean
  ): PresenceStatus | null;
  ```

- [ ] **Step 1: Write failing tests in `src/features/presence/presenceStore.test.ts`**

Write Vitest unit tests using `vi.useFakeTimers()` against `createPresenceStore(...)` with a mock channel factory covering:
1. Reference counting: two `retain(profile)` calls open only **one** channel; releasing one keeps it alive; releasing the second calls `untrack()` and `removeChannel()`.
2. Generation-token race protection: rapid `retain → release → retain` ignores stale `SUBSCRIBED` / `sync` callbacks from the first channel.
3. Immediate sign-out cleanup: `updateProfile(null)` calls `untrack()`, removes the channel, and resets snapshot to `isSynced: false, users: []`.
4. Hidden-tab disconnect: `handleVisibilityChange(true)` disconnects after `PRESENCE_HIDDEN_DISCONNECT_MS` (60s), cancels the timer if `handleVisibilityChange(false)` fires before 60s, and reconnects when visible again after disconnect.
5. Idle transition & track cooldown: after `PRESENCE_IDLE_MS` (5 min) with no `handleUserActivity()`, tracks `status: "idle"`; calling `handleUserActivity()` tracks `status: "active"`, and repeated activity/idle flips within `PRESENCE_TRACK_COOLDOWN_MS` (15s) defer rather than bursting `track()`.
6. Silent degradation & backoff: `CHANNEL_ERROR` or `TIMED_OUT` sets `isSynced: false`, clears stale `users`, removes the channel, and retries after exponential backoff (2s → 4s → ... capped at 60s).

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/features/presence/presenceStore.test.ts`
Expected: FAIL because `@/features/presence/hooks/useOnlinePresence` does not exist.

- [ ] **Step 3: Implement `src/features/presence/hooks/useOnlinePresence.ts`**

Implement `createPresenceStore` and the three React hooks (`useOnlinePresence`, `useOnlineCount`, `useUserPresenceStatus`):
- Maintain a monotonic `generation` counter incremented on every `connect` / `disconnect` so stale async `subscribe` or `sync` callbacks are ignored.
- Serialize teardown (`void ch.untrack().catch(() => {}).finally(() => removeChannel(ch))`) before creating a replacement channel.
- In `useOnlineCount`, use `useSyncExternalStore` returning a cached primitive key (`isSynced ? totalCount : -1`) so components only re-render when `isSynced` or `totalCount` actually changes.
- In `useUserPresenceStatus(userId)`, use `useSyncExternalStore` reading `store.getSnapshot().byUserId.get(userId)?.status ?? null` directly so React bails out whenever that user's status primitive is unchanged.
- Attach browser `visibilitychange`, `pointerdown`, `keydown`, and `touchstart` listeners (passive) only once while refCount > 0 and detach when refCount reaches 0.
- Skip connecting on `/login` and `/set-password` (same check as `Navbar.tsx` and `FloatingChatbox.tsx`).

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/features/presence/presenceStore.test.ts`
Expected: PASS (all 6 tests green).

- [ ] **Step 5: Commit**

```bash
git add src/features/presence/hooks/useOnlinePresence.ts src/features/presence/presenceStore.test.ts
git commit -m "feat(presence): add singleton presence store controller and granular selector hooks"
```

---

### Task 3: `PlayerAvatar` presence dot & `LivePlayerAvatar` on live session rosters

**Files:**
- Modify: `src/components/ui/PlayerAvatar.tsx:1-45`
- Create: `src/features/presence/components/LivePlayerAvatar.tsx`
- Modify: `src/features/sessions/components/SessionDetailView.tsx:31,1144,1368`
- Modify: `src/features/sessions/components/SessionLeaderboard.tsx:24,287,448,521`

**Interfaces:**
- Consumes from Task 1 & Task 2:
  - `type PresenceStatus` from `@/features/presence/utils/presenceUtils`
  - `useUserPresenceStatus` from `@/features/presence/hooks/useOnlinePresence`
- Produces in `src/components/ui/PlayerAvatar.tsx`:
  - Adds optional `presenceStatus?: PresenceStatus | null` prop to `PlayerAvatar`.
- Produces in `src/features/presence/components/LivePlayerAvatar.tsx`:
  ```ts
  export function LivePlayerAvatar({
    playerId,
    name,
    avatarUrl,
    size,
    className,
  }: {
    playerId?: string | null;
    name: string;
    avatarUrl?: string | null;
    size?: "xs" | "sm" | "md";
    className?: string;
  }): React.ReactElement;
  ```

- [ ] **Step 1: Add optional `presenceStatus` dot to `src/components/ui/PlayerAvatar.tsx`**

Update `PlayerAvatar`:
- When `presenceStatus` is `undefined` or `null`, return the exact same `<img>` or `<span>` element as today (zero DOM wrapper change, preserving stacked avatar styles like `ActivityFeed.tsx`).
- When `presenceStatus` is `"active"` or `"idle"`, wrap the avatar in `<span className="relative inline-flex shrink-0">` and render a bottom-right status dot (`h-2 w-2` for `xs`/`sm`, `h-2.5 w-2.5` for `md`) with `bg-emerald-500` (`"active"`) or `bg-amber-400` (`"idle"`), `ring-2 ring-white dark:ring-slate-900`, and `title` / `aria-label` (`"Online"` / `"Idle"`).

- [ ] **Step 2: Create `src/features/presence/components/LivePlayerAvatar.tsx`**

Implement `LivePlayerAvatar` calling `const presenceStatus = useUserPresenceStatus(playerId);` and rendering `<PlayerAvatar name={name} avatarUrl={avatarUrl} size={size} className={className} presenceStatus={presenceStatus} />`.

- [ ] **Step 3: Wire `LivePlayerAvatar` into live session rosters only**

- In `src/features/sessions/components/SessionDetailView.tsx`:
  - Replace `PlayerAvatar` with `LivePlayerAvatar` at line 1144 (checked-in players list, passing `playerId={c.player_id || c.player?.id}`) and line 1368 (employee picker, passing `playerId={emp.id}`).
- In `src/features/sessions/components/SessionLeaderboard.tsx`:
  - Replace `PlayerAvatar` with `LivePlayerAvatar` at lines 287 (podium), 448 (standings table), and 521 (provisional list), passing `playerId={player.id}`.
  - Leave line 626 (historical match cards) as plain `PlayerAvatar`.
- Leave `src/features/activity/components/ActivityFeed.tsx` untouched.

- [ ] **Step 4: Verify TypeScript and lint**

Run: `npx tsc --noEmit && npm run lint`
Expected: Exit code 0 with no errors.

- [ ] **Step 5: Commit**

```bash
git add src/components/ui/PlayerAvatar.tsx src/features/presence/components/LivePlayerAvatar.tsx src/features/sessions/components/SessionDetailView.tsx src/features/sessions/components/SessionLeaderboard.tsx
git commit -m "feat(presence): add PlayerAvatar presence dot and wire LivePlayerAvatar into session rosters"
```

---

### Task 4: Navbar `OnlineUsersPill` component and `Navbar.tsx` integration

**Files:**
- Create: `src/features/presence/components/OnlineUsersPill.tsx`
- Modify: `src/components/layout/Navbar.tsx:1-25,156-164`

**Interfaces:**
- Consumes from Task 2 (`@/features/presence/hooks/useOnlinePresence`):
  - `useOnlineCount`, `useOnlinePresence`
- Consumes from Task 3 (`@/components/ui/PlayerAvatar`):
  - `PlayerAvatar` with `presenceStatus?: PresenceStatus | null`
- Consumes from existing codebase:
  - `Badge` from `@/components/ui/badge`
  - `cn`, `formatRating` from `@/lib/utils`
- Produces in `src/features/presence/components/OnlineUsersPill.tsx`:
  ```ts
  export function OnlineUsersPill({
    currentUserId,
  }: {
    currentUserId: string;
  }): React.ReactElement | null;
  ```

- [ ] **Step 1: Create `src/features/presence/components/OnlineUsersPill.tsx`**

Implement `OnlineUsersPill`:
- Keep the outer trigger subscribed only to `useOnlineCount()` so the closed pill does not re-render when the list order or an individual's idle status changes. Render an inner `<OnlineUsersPopover currentUserId={currentUserId} onClose={...} />` that calls `useOnlinePresence()` only while `isOpen` is `true`.
- Return `null` when `!isSynced || totalCount === 0` (no `"0 online"` flash on initial load or channel error).
- Trigger button: compact pill styled to harmonize with `LiveNavbarClock` in `Navbar.tsx` — pulsing emerald dot + `{totalCount}` on mobile, `{totalCount} online` on `sm:` and above. Include `aria-expanded={isOpen}`, `aria-haspopup="dialog"`, and `aria-label={`${totalCount} players online`}`.
- Popover (`role="dialog"`, `aria-label="Online players"`):
  - Viewport-clamped width: `w-72 max-w-[calc(100vw-2rem)]`, `max-h-80 overflow-y-auto`, right-aligned under the pill.
  - Header showing `"Online Now"` and `"{activeCount} active"` (plus `· {idleCount} idle` if `idleCount > 0`).
  - Each row shows `PlayerAvatar` with `presenceStatus={user.status}`, display name (with subtle `You` tag if `user.userId === currentUserId`), `"Idle"` text indicator when `user.status === "idle"` (so status isn't color-only), and either `ADMIN` badge (`variant="volt"`) or `★ {formatRating(user.skillRating)}` badge when `skillRating !== null`.
  - Close on outside `mousedown`, `Escape` key (returning focus to the trigger button), or clicking the pill again.

- [ ] **Step 2: Mount `OnlineUsersPill` in `src/components/layout/Navbar.tsx`**

In [Navbar.tsx:156-164](file:///C:/Dev/React%20Projects/pickleball/src/components/layout/Navbar.tsx#L156-L164), render `{!isLoginPage && userProfile && <OnlineUsersPill currentUserId={userProfile.id} />}` right beside `<LiveNavbarClock />`.

- [ ] **Step 3: Verify TypeScript and lint**

Run: `npx tsc --noEmit && npm run lint`
Expected: Exit code 0 with no errors.

- [ ] **Step 4: Commit**

```bash
git add src/features/presence/components/OnlineUsersPill.tsx src/components/layout/Navbar.tsx
git commit -m "feat(presence): add OnlineUsersPill and popover to Navbar"
```

---

### Task 5: Floating Chatbox online count badge & final verification

**Files:**
- Modify: `src/features/chat/components/FloatingChatbox.tsx:1-25,363-375`

**Interfaces:**
- Consumes from Task 2 (`@/features/presence/hooks/useOnlinePresence`):
  - `useOnlineCount`

- [ ] **Step 1: Wire `useOnlineCount` into `FloatingChatbox.tsx`**

In `src/features/chat/components/FloatingChatbox.tsx`:
- Call `const { totalCount: onlineCount, isSynced: isPresenceSynced } = useOnlineCount(!isAuthPage && Boolean(userProfile));`
- In the chat drawer header next to `<h2 ...>Chat</h2>` (lines 365-373), render a subtle muted count when `isPresenceSynced && onlineCount > 0`:
  `· {onlineCount} online` (styled in `text-[11px] font-mono text-slate-500 dark:text-slate-400`).

- [ ] **Step 2: Run full verification suite**

Run: `npx tsc --noEmit && npm test && npm run lint && npm run build`
Expected: TypeScript clean, all Vitest suites pass, ESLint clean, Next.js production build succeeds.

- [ ] **Step 3: Commit**

```bash
git add src/features/chat/components/FloatingChatbox.tsx
git commit -m "feat(presence): show online count in FloatingChatbox header"
```
