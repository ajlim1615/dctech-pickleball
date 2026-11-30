# Monthly Rankings Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a Monthly Rankings view alongside All-Time Rankings on `/rankings`, ranking active club players by monthly record (win rate → wins → point differential) with a month picker for current and past months in Philippine Time (`Asia/Manila`).

**Architecture:**
- **Database:** Add a partial index on `matches(ended_at)` for completed matches, extract a `security_invoker` view `public.ranked_completed_matches` as the single source of truth for counted ranked games, and add purely additive RPCs (`public.leaderboard_stats_range(p_since, p_until)` and `public.leaderboard_months()`) so the live site stays zero-downtime compatible.
- **Domain & Extensibility:** Add `monthlyQualifyGames: 3` to `RATING_RULES` in `ratingConfig.ts`, add pure PHT month helpers in `src/features/rankings/utils/months.ts`, and centralize ranking rules and display formatting in a mode descriptor module (`src/features/rankings/utils/leaderboardModes.ts`) so `buildLeaderboard` and all UI components are data-driven and ready for future periods (quarterly, yearly, custom seasons).
- **Server & UI:** `/rankings` awaits Next.js 16 `searchParams` (`view`, `month`) on SSR, preserves deactivated employees in past-month archives, filters `PlayerStatsModal` match history to the selected month when opened from Monthly view, and updates in-app Guide copy.

**Tech Stack:** Next.js 16 (App Router, async `searchParams`, server actions), React 19, TypeScript, Supabase PostgreSQL (views, indexes, RPCs), Tailwind CSS, Vitest.

**Spec:** Conversation of 2026-11-30 (no separate spec file). Approved decisions:
- Monthly ranking order: **Win Rate → Wins → Point Differential** (`points_for - points_against`) for completed ranked matches in that month. Ties on all three share competition rank (`1, 2, 2, 4`) and display A–Z.
- Scope: **Current month + browse past months** using `Asia/Manila` (UTC+8) month boundaries.
- Qualification threshold: **`monthlyQualifyGames: 3`** (configured independently in `ratingConfig.ts` so it can be tuned later without affecting All-Time `qualifyGames`).

## Global Constraints

- All-Time rankings behavior, ordering, and qualification rules must remain completely unchanged.
- Database migration must be **strictly additive** (never drop or alter the existing 1-arg `public.leaderboard_stats(timestamptz)` in place so the live deployment never hits `PGRST202`).
- Month boundaries are always **Philippine Standard Time (`Asia/Manila`, UTC+8)** half-open intervals `[YYYY-MM-01T00:00:00+08:00, nextMonth-01T00:00:00+08:00)`.
- Non-guest employee profiles only (always excluding guests via `isGuestProfile` and `admin@dctechmicro.com`). Active-only (`is_active = true`) applies to All-Time; monthly views include any non-guest player who played in that month so past-month archives stay accurate if an employee is later deactivated.
- All new SQL views and RPCs use `security_invoker` (`security_invoker = true` for views; `security invoker`, `stable`, `set search_path = ''` for functions), revoked from `public, anon` and granted only to `authenticated`.
- In Next.js 16, `searchParams` in `src/app/(app)/rankings/page.tsx` is a `Promise` and must be `await`ed.

## Review Focus

1. **PHT midnight month boundary:** A match ended at `2026-11-01T00:15:00+08:00` (`2026-10-31T16:15:00Z` UTC) belongs to `2026-11`, not `2026-10`, and December (`2026-12`) rolls over to `2027-01-01T00:00:00+08:00`. Pinned in Task 2.
2. **Invalid or future `?month=` param:** Malformed strings (`"abc"`, `"2026-13"`, `"2026-00"`) or future months (`> currentPhtMonthKey()`) safely fall back to the current PHT month instead of throwing. Pinned in Task 2 and Task 4.
3. **Inactive players (0 games) vs. deactivated employees in past months:** Players with `0` ranked games in a month are excluded from Monthly (Task 3); an employee who played in October and was later deactivated (`is_active = false`) still appears in October's archive (Task 4).
4. **Point-differential tie-breaking (including negatives) & shared ranks:** Equal win rate and wins break on `point_diff` descending (`-5` beats `-12`); equal win rate, wins, and `point_diff` share competition rank (`1, 1, 3`) with `tied: true`. Pinned in Task 3.
5. **Empty month & `PlayerStatsModal` consistency:** On a month with 0 ranked games, the All-Time / Monthly tab bar and month picker stay rendered so users aren't trapped. Clicking a player in Monthly view shows that month's matches and `+/-` Point Diff in `PlayerStatsModal`, not all-time matches. Pinned in Task 4 and Task 5.

---

### Task 1: Additive database migration (index, shared view, RPCs) and generated types

**Files:**
- Create: `supabase/migrations/20261130000000_monthly_leaderboard.sql`
- Modify: `src/types/database.types.ts:713-726`

**Interfaces:**
- Produces SQL objects (all additive; existing `public.leaderboard_stats(timestamptz)` is untouched):
  - Partial index `idx_matches_completed_ended_at` on `public.matches (ended_at desc) where status = 'completed' and ended_at is not null`.
  - View `public.ranked_completed_matches` (`with (security_invoker = true)`): completed matches joined to `sessions` where `s.status in ('active', 'completed')` and `strpos(coalesce(s.description, ''), '[ranked:false]') = 0`. Exposes `id`, `session_id`, `ended_at`, `team_a_score`, `team_b_score`, `winning_team`.
  - RPC `public.leaderboard_stats_range(p_since timestamptz default null, p_until timestamptz default null)` returning `(player_id uuid, games integer, wins integer, losses integer, points_for integer, points_against integer)` querying `public.ranked_completed_matches` joined to `public.match_players`, filtered by `(p_since is null or m.ended_at >= p_since) and (p_until is null or m.ended_at < p_until)`.
  - RPC `public.leaderboard_months()` returning `(month text)` — distinct `to_char(timezone('Asia/Manila', ended_at), 'YYYY-MM')` from `public.ranked_completed_matches` where `ended_at is not null`, ordered `month desc`.
- Produces TS types in `src/types/database.types.ts`:
  - `leaderboard_stats_range`: `{ Args: { p_since?: string | null; p_until?: string | null }; Returns: { player_id: string; games: number; wins: number; losses: number; points_for: number; points_against: number }[] }`
  - `leaderboard_months`: `{ Args: Record<string, never>; Returns: { month: string }[] }`

- [ ] **Step 1: Write `supabase/migrations/20261130000000_monthly_leaderboard.sql`**

Create the partial index, `public.ranked_completed_matches` view (`with (security_invoker = true)`), `public.leaderboard_stats_range`, and `public.leaderboard_months`. Revoke access from `public, anon` and grant `select` on the view and `execute` on both functions to `authenticated`. End with `notify pgrst, 'reload schema';`.

- [ ] **Step 2: Update `src/types/database.types.ts:713-726`**

Keep `leaderboard_stats` intact and add `leaderboard_stats_range` and `leaderboard_months` entries in `Database["public"]["Functions"]`.

- [ ] **Step 3: Verify TypeScript compiles cleanly**

Run: `npx tsc --noEmit`
Expected: Exit code 0 with no errors.

- [ ] **Step 4: Commit**

```bash
git add supabase/migrations/20261130000000_monthly_leaderboard.sql src/types/database.types.ts
git commit -m "feat(db): add ranked_completed_matches view, ended_at index, and monthly RPCs"
```

---

### Task 2: Pure PHT month key and range helpers

**Files:**
- Create: `src/features/rankings/utils/months.ts`
- Test: `src/features/rankings/months.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export function isValidMonthKey(value: string | null | undefined): value is string;
  export function currentPhtMonthKey(now?: Date): string;
  export function monthRangePht(monthKey: string): { since: string; until: string } | null;
  export function formatMonthLabel(monthKey: string): string;
  export function buildAvailableMonths(dbMonths: string[], currentMonth: string): string[];
  export function resolveMonthKey(requested: string | null | undefined, currentMonth: string): string;
  ```

- [ ] **Step 1: Write failing tests in `src/features/rankings/months.test.ts`**

```ts
import { describe, it, expect } from "vitest";
import {
  isValidMonthKey,
  currentPhtMonthKey,
  monthRangePht,
  formatMonthLabel,
  buildAvailableMonths,
  resolveMonthKey,
} from "@/features/rankings/utils/months";

describe("months utils (Asia/Manila)", () => {
  it("validates YYYY-MM month keys", () => {
    expect(isValidMonthKey("2026-11")).toBe(true);
    expect(isValidMonthKey("2026-01")).toBe(true);
    expect(isValidMonthKey("2026-13")).toBe(false);
    expect(isValidMonthKey("2026-00")).toBe(false);
    expect(isValidMonthKey("abc")).toBe(false);
    expect(isValidMonthKey(null)).toBe(false);
  });

  it("computes current month in Asia/Manila across UTC month boundaries", () => {
    // 2026-10-31 16:15 UTC is 2026-11-01 00:15 PHT
    expect(currentPhtMonthKey(new Date("2026-10-31T16:15:00Z"))).toBe("2026-11");
    // 2026-10-31 15:59 UTC is 2026-10-31 23:59 PHT
    expect(currentPhtMonthKey(new Date("2026-10-31T15:59:00Z"))).toBe("2026-10");
  });

  it("returns half-open PHT month ranges and handles December rollover", () => {
    expect(monthRangePht("2026-11")).toEqual({
      since: "2026-11-01T00:00:00+08:00",
      until: "2026-12-01T00:00:00+08:00",
    });
    expect(monthRangePht("2026-12")).toEqual({
      since: "2026-12-01T00:00:00+08:00",
      until: "2027-01-01T00:00:00+08:00",
    });
    expect(monthRangePht("2026-13")).toBeNull();
  });

  it("formats readable month labels", () => {
    expect(formatMonthLabel("2026-11")).toBe("November 2026");
    expect(formatMonthLabel("2027-01")).toBe("January 2027");
  });

  it("merges, deduplicates, drops future/invalid months, and sorts descending", () => {
    expect(buildAvailableMonths(["2026-09", "2026-11", "2026-10", "2027-01", "bad"], "2026-11")).toEqual([
      "2026-11",
      "2026-10",
      "2026-09",
    ]);
    expect(buildAvailableMonths([], "2026-11")).toEqual(["2026-11"]);
  });

  it("falls back to currentMonth for invalid or future requested months", () => {
    expect(resolveMonthKey("2026-10", "2026-11")).toBe("2026-10");
    expect(resolveMonthKey("2026-12", "2026-11")).toBe("2026-11");
    expect(resolveMonthKey("2099-13", "2026-11")).toBe("2026-11");
    expect(resolveMonthKey(undefined, "2026-11")).toBe("2026-11");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/features/rankings/months.test.ts`
Expected: FAIL with module not found.

- [ ] **Step 3: Implement `src/features/rankings/utils/months.ts`**

Use `Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila", year: "numeric", month: "2-digit" })` (`formatToParts`) in `currentPhtMonthKey` so it never depends on host timezone. Format labels with `Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" })` on `new Date(Date.UTC(year, month - 1, 1))`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/features/rankings/months.test.ts`
Expected: PASS (6/6 tests).

- [ ] **Step 5: Commit**

```bash
git add src/features/rankings/utils/months.ts src/features/rankings/months.test.ts
git commit -m "feat(rankings): add PHT month range and label helpers"
```

---

### Task 3: Mode descriptor, `monthlyQualifyGames` config, and `buildLeaderboard` monthly mode

**Files:**
- Modify: `src/features/rankings/ratingConfig.ts:21-25`
- Create: `src/features/rankings/utils/leaderboardModes.ts`
- Modify: `src/features/rankings/utils/leaderboard.ts:18-89`
- Test: `src/features/rankings/leaderboard.test.ts`

**Interfaces:**
- Produces in `ratingConfig.ts`:
  - `RATING_RULES.monthlyQualifyGames = 3` (independent of `qualifyGames`).
- Produces in `leaderboardModes.ts`:
  ```ts
  export type LeaderboardMode = "all_time" | "monthly";
  export interface LeaderboardModeConfig {
    mode: LeaderboardMode;
    includeZeroGames: boolean;
    qualifyGames: (rules: RatingRules) => number;
    compareStanding: (a: RankedPlayer, b: RankedPlayer) => number;
    unrankedRankBadge: string;
    unrankedHeading: string;
    unrankedSubLabel: (gamesToQualify: number) => string;
    podiumHeading: (periodLabel?: string) => string;
    podiumSubtitle: (totalPlayers: number) => string;
    podiumOpenSpotFooter: (rules: RatingRules) => string;
    throneEyebrow: (periodLabel?: string) => string;
    formatPrimaryStat: (player: RankedPlayer) => string;
    formatSecondaryStat: (player: RankedPlayer) => string;
    formatThroneStats: (player: RankedPlayer) => string;
    formatUnrankedStat: (player: RankedPlayer) => string;
  }
  export function formatPointDiff(diff: number): string;
  export function getLeaderboardModeConfig(mode: LeaderboardMode): LeaderboardModeConfig;
  ```
- Produces in `leaderboard.ts`:
  - Adds `point_diff: number` to `RankedPlayer` (`points_for - points_against`).
  - Re-exports `LeaderboardMode`.
  - `buildLeaderboard(profiles, totals, rules = RATING_RULES, mode: LeaderboardMode = "all_time"): RankedPlayer[]` delegates qualification count, zero-game filtering, and standing comparison to `getLeaderboardModeConfig(mode)`.

- [ ] **Step 1: Add failing monthly tests to `src/features/rankings/leaderboard.test.ts`**

Add a `describe("buildLeaderboard (monthly)", ...)` block testing:
1. Ranks by win rate, ignoring higher `skill_rating` (2.20 player at 4W-1L / 80% beats 3.80 player at 3W-2L / 60%).
2. Breaks equal win rate by wins, then by `point_diff` descending (including negative point diffs: `-5` beats `-12`).
3. Shares competition rank (`1, 1, 3`) and sets `tied: true` when win rate, wins, and `point_diff` are equal.
4. Excludes players with 0 games in that month completely.
5. Keeps players with `1..2` games as unranked (`rank: null`, `qualified: false`, `gamesToQualify: 3 - games`), listed after ranked players, and respects a custom `rules.monthlyQualifyGames` override without affecting `all_time`.
6. Tests `formatPointDiff`: `12` → `"+12"`, `-4` → `"-4"`, `0` → `"0"`.

- [ ] **Step 2: Run test to verify new tests fail**

Run: `npx vitest run src/features/rankings/leaderboard.test.ts`
Expected: FAIL on the new monthly tests.

- [ ] **Step 3: Implement `ratingConfig.ts`, `leaderboardModes.ts`, and update `leaderboard.ts`**

- Add `monthlyQualifyGames: 3` to `RATING_RULES`.
- Implement `leaderboardModes.ts` with `"all_time"` (preserves exact existing copy & comparator) and `"monthly"` (`includeZeroGames: false`, `qualifyGames: (r) => r.monthlyQualifyGames`, comparator: `winRatio desc → games_won desc → point_diff desc`, primary stat `{win_rate}%`, secondary stat `{wins}W {losses}L · {formatPointDiff(point_diff)} pts`, unranked heading `"Not yet ranked this month"`, etc.).
- Update `buildLeaderboard` to compute `point_diff` on every `RankedPlayer` and delegate mode-specific behavior to `getLeaderboardModeConfig(mode)`.

- [ ] **Step 4: Run test to verify all tests pass**

Run: `npx vitest run src/features/rankings/leaderboard.test.ts`
Expected: PASS (all all-time + monthly tests).

- [ ] **Step 5: Commit**

```bash
git add src/features/rankings/ratingConfig.ts src/features/rankings/utils/leaderboardModes.ts src/features/rankings/utils/leaderboard.ts src/features/rankings/leaderboard.test.ts
git commit -m "feat(rankings): add mode descriptor, monthlyQualifyGames, and monthly standings"
```

---

### Task 4: Server actions, date-filtered match history, and `/rankings` SSR wiring

**Files:**
- Modify: `src/features/rankings/api/rankingActions.ts:1-35`
- Modify: `src/features/players/api/playerActions.ts:67-125`
- Modify: `src/app/(app)/rankings/page.tsx:1-11`

**Interfaces:**
- Consumes: `buildLeaderboard`, `LeaderboardMode` (Task 3); `currentPhtMonthKey`, `monthRangePht`, `buildAvailableMonths`, `resolveMonthKey` (Task 2).
- Produces in `rankingActions.ts`:
  ```ts
  export type { RankedPlayer, LeaderboardMode };
  export async function getLeaderboard(options?: {
    since?: string;
    until?: string;
    mode?: LeaderboardMode;
  }): Promise<RankedPlayer[]>;
  export async function getMonthlyLeaderboard(monthKey?: string): Promise<{
    month: string;
    rankings: RankedPlayer[];
  }>;
  export async function getAvailableRankingMonths(): Promise<string[]>;
  ```
- Produces in `playerActions.ts`:
  - `getPlayerMatchHistory(userId, options?: { limit?: number; includePlacements?: boolean; since?: string; until?: string })`: when `since`/`until` are supplied, filters `matches` by `status = 'completed'`, `ended_at >= since`, `ended_at < until` (and fetches enough `match_players` rows or filters via `matches` first so older months are never truncated by recent games).

- [ ] **Step 1: Update `src/features/rankings/api/rankingActions.ts`**

- In `getLeaderboard`:
  - Call `supabase.rpc("leaderboard_stats_range", { p_since: options?.since ?? null, p_until: options?.until ?? null })`.
  - For `mode === "monthly"`, do **not** filter `.eq("is_active", true)` on `profiles` so players who played in a past month and were later deactivated remain in historical archives (still filter `.neq("email", "admin@dctechmicro.com")` and `!isGuestProfile(p)`). For `mode === "all_time"`, keep `.eq("is_active", true)`.
  - Pass `options?.mode ?? "all_time"` to `buildLeaderboard`.
- Add `getMonthlyLeaderboard(monthKey?: string)`: resolve `month = resolveMonthKey(monthKey, currentPhtMonthKey())`, compute `range = monthRangePht(month)!`, return `{ month, rankings: await getLeaderboard({ since: range.since, until: range.until, mode: "monthly" }) }`.
- Add `getAvailableRankingMonths()`: call `supabase.rpc("leaderboard_months")`, extract `month` strings (falling back to `[]` on error with `console.error`), return `buildAvailableMonths(dbMonths, currentPhtMonthKey())`.

- [ ] **Step 2: Add optional `{ since, until }` date-range filtering to `getPlayerMatchHistory` in `src/features/players/api/playerActions.ts`**

When `options.since` or `options.until` is set:
- Query `matches` for completed matches within `[since, until)` that include `userId` (or fetch `match_players` without the small `limit * 2` cap, then filter `matches` with `.eq("status", "completed")`, `.gte("ended_at", since)`, `.lt("ended_at", until)`), ensuring a player's past-month matches are returned accurately even if they played 100+ games in later months.
- Leave the default (no `since`/`until`) query path completely unchanged.

- [ ] **Step 3: Update `src/app/(app)/rankings/page.tsx`**

Accept `searchParams: Promise<{ view?: string; month?: string }>`, await it, resolve:
- `initialView: LeaderboardMode = params.view === "monthly" ? "monthly" : "all_time"`
- `currentMonth = currentPhtMonthKey()`
- `initialMonth = resolveMonthKey(params.month, currentMonth)`
Fetch in parallel:
- `availableMonths = getAvailableRankingMonths()`
- `initialRankings = initialView === "monthly" ? getMonthlyLeaderboard(initialMonth).then((r) => r.rankings) : getLeaderboard()`
- `authData = getCurrentUser()`
Pass `initialRankings`, `initialView`, `initialMonth`, `availableMonths`, and `canRemovePhotos` to `<LeaderboardTable />`.

- [ ] **Step 4: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: Exit code 0 (or only prop-type mismatch on `LeaderboardTable` until Task 5 updates its props).

- [ ] **Step 5: Commit**

```bash
git add src/features/rankings/api/rankingActions.ts src/features/players/api/playerActions.ts src/app/(app)/rankings/page.tsx
git commit -m "feat(rankings): add monthly server actions, historical archive support, and date-filtered match history"
```

---

### Task 5: Data-driven Monthly UI, PlayerStatsModal monthly context, and Guide copy

**Files:**
- Modify: `src/features/rankings/components/LeaderboardTable.tsx`
- Modify: `src/features/rankings/components/RankingsPodium.tsx`
- Modify: `src/features/rankings/components/RankingsLadder.tsx`
- Modify: `src/features/rankings/components/NewPlayersList.tsx`
- Modify: `src/features/rankings/components/ThroneRoomModal.tsx`
- Modify: `src/features/rankings/components/PlayerStatsModal.tsx`
- Modify: `src/features/guide/data/guideData.ts`

**Interfaces:**
- Consumes: `getLeaderboard`, `getMonthlyLeaderboard`, `RankedPlayer`, `LeaderboardMode` (Task 4); `getLeaderboardModeConfig`, `formatPointDiff` (Task 3); `formatMonthLabel`, `monthRangePht` (Task 2).
- Produces:
  - `LeaderboardTableProps`: adds optional `initialView?: LeaderboardMode`, `initialMonth?: string`, `availableMonths?: string[]`.
  - `RankingsPodium`, `RankingsLadder`, `NewPlayersList`, `ThroneRoomModal`, `PlayerStatsModal`: accept optional `mode?: LeaderboardMode` (default `"all_time"`) and `periodLabel?: string` where applicable, delegating text and primary/secondary formatting to `getLeaderboardModeConfig(mode)`.

- [ ] **Step 1: Update `RankingsPodium.tsx`, `NewPlayersList.tsx`, and `ThroneRoomModal.tsx` to read from `getLeaderboardModeConfig(mode)`**

- `RankingsPodium`: accept `mode?: LeaderboardMode` and `periodLabel?: string`. Render `config.podiumHeading(periodLabel)`, `config.podiumSubtitle(totalPlayers)`, `config.formatPrimaryStat(player)`, `config.formatSecondaryStat(player)`, and `config.podiumOpenSpotFooter(RATING_RULES)`.
- `NewPlayersList`: accept `mode?: LeaderboardMode`. Render `config.unrankedHeading`, `config.unrankedSubLabel(player.gamesToQualify)`, and `config.formatUnrankedStat(player)`.
- `ThroneRoomModal`: accept `mode?: LeaderboardMode` and `periodLabel?: string`. Render `config.throneEyebrow(periodLabel)` and `config.formatThroneStats(ruler)`.

- [ ] **Step 2: Update `RankingsLadder.tsx`**

- Add `"point_diff"` to `SortField` with label `"+/-"`.
- Accept `mode?: LeaderboardMode` (`"all_time"` default).
- In `"monthly"` mode:
  - Desktop columns: `Rank`, `Name`, `Win rate`, `Wins`, `Games`, `+/-`, Actions (color `point_diff` emerald for `> 0`, rose/slate for `< 0`, muted for `0`, formatted via `formatPointDiff`).
  - Mobile row: trailing primary stat `config.formatPrimaryStat(player)`, subtitle `config.formatSecondaryStat(player)`.
  - Unranked rank cell: `config.unrankedRankBadge` (`"New"` vs `"—"`).

- [ ] **Step 3: Update `PlayerStatsModal.tsx`**

- Accept optional `mode?: LeaderboardMode` and `periodLabel?: string`.
- In `"monthly"` mode:
  - Show a subtle period badge in the modal header (e.g., `November 2026`).
  - Replace the 4th stat card (`SKILL RATING`) with `POINT DIFF` showing `formatPointDiff(player.point_diff)` (keeping `GAMES PLAYED`, `GAMES WON`, `WIN RATE` as cards 1–3).
  - Match history heading reads `${periodLabel} Match History` (and empty copy notes no logged matches in that month).

- [ ] **Step 4: Update `LeaderboardTable.tsx`**

- Add state for `view` (`initialView ?? "all_time"`), `selectedMonth` (`initialMonth`), `isLoadingView`, and a `useRef` cache `Map<string, RankedPlayer[]>` seeded from `initialRankings`. Sync `rankings` and the active cache key when `initialRankings` prop changes (so `router.refresh()` never shows stale cached data).
- Render the **All-Time / Monthly** tab bar (`role="tablist"`) and (when `view === "monthly"`) the **Month picker** (`ChevronLeft` older month, `<select>` of `availableMonths` labeled via `formatMonthLabel`, `ChevronRight` newer month) **above** the empty-state check so it stays visible even on an empty month.
- On tab or month switch: reset `sortField` to `"rank"` and `sortOrder` to `"asc"`, update URL via `window.history.replaceState`, serve from cache or fetch via `getLeaderboard()` / `getMonthlyLeaderboard(month)` with a request-sequence guard against out-of-order responses.
- In `handleViewPlayer(player)`: when `view === "monthly"`, compute `monthRangePht(selectedMonth)` and pass `{ since, until, limit: 100, includePlacements: true }` to `getPlayerMatchHistory`.
- Add `case "point_diff"` to the `sorted` comparator and include `Point diff` in the mobile sort `<select>` when `view === "monthly"`.
- Show a month-specific empty card when `view === "monthly" && rankings.length === 0 && !isLoadingView`: `"No ranked games in ${formatMonthLabel(selectedMonth)} yet"`.
- Pass `mode={view}` and `periodLabel={view === "monthly" ? formatMonthLabel(selectedMonth) : undefined}` to `RankingsPodium`, `RankingsLadder`, `NewPlayersList`, `ThroneRoomModal`, and `PlayerStatsModal`.

- [ ] **Step 5: Update `src/features/guide/data/guideData.ts`**

Add a concise sentence to `RATING_GUIDE_COPY.ranked` (or a new `RATING_GUIDE_COPY.monthly` entry included in the Rankings guide card) explaining that Monthly rankings reset each calendar month (PHT) and rank players by win rate, wins, and point differential after `RATING_RULES.monthlyQualifyGames` ranked games.

- [ ] **Step 6: Run full test suite, typecheck, and production build**

Run: `npx vitest run && npx tsc --noEmit && npm run build`
Expected: All unit tests pass (including `guideData.test.ts`, `months.test.ts`, `leaderboard.test.ts`, `podium.test.ts`, `throneRoom.test.ts`), `tsc` exits 0, `next build` exits 0.

- [ ] **Step 7: Commit**

```bash
git add src/features/rankings/components/ src/features/guide/data/guideData.ts
git commit -m "feat(rankings): add monthly rankings UI, month picker, monthly modal stats, and guide copy"
```
