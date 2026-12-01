# Online & Active Presence Design

**Date:** 2026-12-01
**Status:** Updated with architectural review refinements

## Intent & Why

DCTECH Pickleball is an internal company open-play app where employees check live courts, manage queues, browse rankings, and talk in Club Chat. Today, there is no way to tell whether other players are currently in the app, around to reply in chat, or actively watching the queue. Adding lightweight real-time presence makes the app feel alive, helps club chat feel responsive, and gives court organizers a quick signal of who has the app open—without spending any Vercel Function invocations or Postgres writes on the free tier.

## Goals

- Show a live count of currently online signed-in users in the top navigation bar (desktop and mobile) with a clickable/tappable popover listing who is online and whether they are **Active** or **Idle**.
- Show the live online count in `FloatingChatbox.tsx` so users know others are around to chat.
- Show subtle presence status dots on live player lists (session roster/check-ins, employee queue picker, session standings) without causing whole-page re-renders.
- Stay comfortably within **Vercel Free (Hobby)** and **Supabase Free** limits: zero Vercel Function calls, zero Postgres writes, zero extra WebSocket connections, minimal Realtime message fan-out, and graceful degradation on channel errors.

## Non-Goals

- No persistent `"Last seen X minutes ago"` history or Postgres `last_seen_at` column/migration.
- No per-route tracking (e.g., `"Viewing /rankings"`) that broadcasts on every navigation.
- No "Invisible / Appear Offline" user setting in this first release.
- No new `/admin` analytics dashboard or session history log.
- No presence dots on historical event/match cards (`ActivityFeed.tsx` or completed match history rows in `SessionLeaderboard.tsx`).

## Anti-Goals

- **No Realtime message spam:** Never broadcast on mouse moves, scroll events, route changes, or rapid active/idle flapping.
- **No zombie connections:** Backgrounded/locked mobile tabs must not hold Supabase Realtime connections open indefinitely.
- **No duplicate channels or teardown races:** Mounting multiple UI consumers, StrictMode double-mounts, or rapid visibility toggles must never collide on the fixed presence channel name.
- **No double-counting multi-tab users:** A player with 3 tabs open counts as 1 online user.
- **No whole-page re-renders:** Presence updates must never re-render large parent views like `SessionDetailView.tsx` or `SessionLeaderboard.tsx`.
- **No authorization reliance:** Presence payloads are client-authored and strictly non-authoritative UI metadata.

## Constraints

- **Stack:** Next.js 16 App Router, React 19, TypeScript, Tailwind CSS v4, `@supabase/supabase-js` (already installed; no new dependencies).
- **Free Tier Guardrails:**
  - Single shared Supabase Realtime Presence channel (`club-presence:global`) per tab on the existing singleton browser client (`src/lib/supabase/client.ts`), owned by a module-level reference-counted controller with monotonic generation tokens and serialized `untrack() → removeChannel()` teardown.
  - Only connects for authenticated users on non-auth routes (never on `/login` or `/set-password`). Immediately untracks and tears down on sign-out.
  - Disconnects after `PRESENCE_HIDDEN_DISCONNECT_MS = 60_000` (60s) when `document.visibilityState === "hidden"` (matching `CHAT_IDLE_DISCONNECT_MS` in `chatUtils.ts`), and reconnects immediately when visible again.
  - Marks a visible tab as `"idle"` after `PRESENCE_IDLE_MS = 5 * 60 * 1000` (5 minutes) with no pointer/keyboard/touch activity, and back to `"active"` on the next interaction.
  - Non-initial `channel.track()` calls are throttled by `PRESENCE_TRACK_COOLDOWN_MS = 15_000` and skipped entirely when the serialized payload is unchanged.
  - On `CHANNEL_ERROR` or `TIMED_OUT`, silently sets `isSynced = false` (hiding online UI cleanly) and retries with bounded exponential backoff (up to 60s) instead of retry-storming.
- **Payload Hygiene & Extensibility:**
  - Versioned payload (`v: 1`) so future fields (court status, typing, session scope) remain backwards-compatible during deploys.
  - `normalizePresenceState` defensively validates every incoming field (non-empty `userId`, `displayName` clamped to 80 chars, `avatarUrl` restricted to `https://` or relative `/`, finite `skillRating`, allowlisted `role` and `status`).
- **Accessibility & Mobile:**
  - Compact mobile pill (`● 8`) with viewport-clamped popover (`max-w-[calc(100vw-2rem)]`).
  - Proper ARIA (`aria-expanded`, `aria-haspopup="dialog"`, `role="dialog"`, focus restoration on `Escape`), and text/screen-reader labels alongside color dots.

## Approaches Considered

1. **Club-Wide Lean Supabase Realtime Presence *(Selected)***
   - Single shared Realtime Presence channel per tab; surfaces online count + popover in Navbar, online count in FloatingChatbox header, and presence dots on live player lists via granular selectors.
   - *Trade-offs:* Ephemeral only (no offline "last seen"), visible to all signed-in members. Best balance of social/chat value, queue/session awareness, and zero DB/Vercel cost.
2. **Queue & Session Readiness Only**
   - Presence dots only inside active session views; no navbar pill or chat count.
   - *Trade-offs:* Slightly fewer Realtime messages, but loses club-wide and chat presence outside active sessions.
3. **Admin-Only Usage Monitor (`last_seen_at` + Live View)**
   - Admin-only panel with Postgres `last_seen_at` heartbeats.
   - *Trade-offs:* Requires DB migration and periodic writes; gives regular players zero benefit.

## Design & UX

### 1. Navbar "Online" Pill & Popover
Placed in the top-right tools cluster of `Navbar.tsx` (next to `LiveNavbarClock`), visible on desktop and mobile once presence has synced (`isSynced && totalCount > 0`):

```text
[ ● 8 online ]  (desktop sm+)     [ ● 8 ]  (compact mobile)
       │
       ▼  click / tap
┌─────────────────────────────────┐
│ Online Now          6 active    │
├─────────────────────────────────┤
│ (●) Juan Dela Cruz (You) ★ 3.45 │  <- green dot = active
│ (●) Maria Santos         ★ 3.80 │
│ (●) Admin Account        ADMIN  │
│ (●) Carlo Reyes · Idle   ★ 3.10 │  <- amber dot = idle
└─────────────────────────────────┘
```

- **Sorting:** Active users first, then idle users; within each group, current user first (tagged `You`), then case-insensitive A–Z by display name.
- **Dismissal:** Closes on outside click, `Escape` key (returning focus to the pill button), or toggling the pill.

### 2. Floating Chatbox Header
In `FloatingChatbox.tsx`, next to the existing `Chat` heading:
- Reads `useOnlineCount()` (re-renders only when the integer count changes) and displays a subtle muted `· 8 online` badge when `isSynced && totalCount > 0`.

### 3. Live Player Avatar Presence Dots
- Extend `PlayerAvatar` with an optional `presenceStatus?: "active" | "idle" | null` prop:
  - `"active"`: emerald dot (`bg-emerald-500`) with `ring-2 ring-white dark:ring-slate-900` at bottom-right.
  - `"idle"`: amber dot (`bg-amber-400`) with the same ring.
  - `null` / `undefined`: renders identically to today (zero regression).
- Add a tiny `LivePlayerAvatar` wrapper (`src/features/presence/components/LivePlayerAvatar.tsx`) that calls `useUserPresenceStatus(playerId)` and forwards `presenceStatus` to `PlayerAvatar`.
- Use `LivePlayerAvatar` in live player lists (`SessionDetailView.tsx` check-ins & employee picker; `SessionLeaderboard.tsx` podium, standings table, and provisional list) — never on historical `ActivityFeed` or match history rows.

## Architecture & Module Boundaries

- **`src/features/presence/utils/presenceUtils.ts`** — Pure domain types, constants, payload builder/comparator, defensive `normalizePresenceState`, `sortOnlineUsers`, `countPresenceSummary`.
- **`src/features/presence/hooks/useOnlinePresence.ts`** — Transport-agnostic singleton external store + Supabase Realtime controller + granular selectors (`useOnlinePresence`, `useOnlineCount`, `useUserPresenceStatus`).
- **`src/features/presence/components/OnlineUsersPill.tsx`** — Navbar pill + accessible popover.
- **`src/features/presence/components/LivePlayerAvatar.tsx`** — Thin leaf wrapper isolating per-user presence subscriptions from large parent views.
