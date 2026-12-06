# Queue Fairness and Reliability Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the session queue dependable and fair: Release A fixes reliability without changing who plays; Release B makes one rule decide who plays, everywhere.

**Architecture:**
- Matchmaking stays a pure TypeScript module (`src/features/queue/matchmaking`).
- Release B adds four pieces:
  - a derived **games waited** count, built by one shared line builder;
  - a **game-mode rule table**;
  - a **candidate pipeline** in the strategy context, so the rest rule is applied once, not per mode;
  - the rule inside the existing replacement picker, so cards, refills and Auto-pick agree.
- Up Next cards become the only automatic way players are picked: they stay fixed, and Call next starts them.
- A pure session simulation guards future tuning.

**Tech Stack:** Next.js (read `node_modules/next/dist/docs/` before touching Next APIs), React, Supabase (plpgsql, realtime), Vitest.

**Spec:** `docs/superpowers/specs/2026-12-06-queue-fairness-design.md`

## Global Constraints

- Release A on branch `fix/queue-reliability` from `master`. Release B on branch `feat/queue-fairness` from `master` **after Release A is merged and has run in one real session**.
- Never commit `src/features/admin/api/adminActions.ts`, `skills-lock.json` or `supabase/.temp/*` (unrelated local changes).
- Never `supabase db push`. SQL test recipe: send `supabase/tests/_fixtures.sql` + unapplied migrations + the test file as ONE `execute_sql` query; pass = error text `ALL TESTS PASSED` (always rolls back).
- Live migrations (`apply_migration`, project `fuofachkihszubrcrkww`) only in the ship tasks, only after the owner says OK, never during a session. Afterwards, rename each local file to the version `apply_migration` recorded.
- The dev app writes to the live DB: no click-through testing while a session runs. Preview UI changes locally before pushing.
- Keep the dark stadium look; no new dependencies. Copy exactly as in the spec.
- **Admin actions always override the automatic rules** (spec B0): no task may let the rest rule, replay check, fixed cards, refills or Call next change a hand-edited card or block an admin's own pick or line move.
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

- **Pairs:** a pair whose partner has waited fewer games must still be playable, and refills never split a pair (tests in B2 and B3).
- **Manual moves** (move back, swap places, remove from court): games waited follows `joined_at`, so a player moved behind someone never outranks them (test in B1).
- **Callers without games waited** (old data, missing starts): the rest rule must not apply and nothing may hold (tests in B2 and B3).
- **Refill with nobody suitable:** the card is dropped and its players go back to the pool; no half card, no crash (test in B4).
- **Hand-edited cards** are never raided for refills, new cards or Call next (tests in B4 and B5).

---

# Release A: reliability

### Task A1: Commit stable Up Next card ids

Already written and SQL-tested (spec 1).

**Files (exist):** `supabase/migrations/20261206120000_up_next_stable_card_ids.sql`, `supabase/tests/up_next_stable_ids.test.sql`, `src/features/queue/api/upNextActions.ts` (`UP_NEXT_CHANGED_MESSAGE` in `startOnCourt`)

- [ ] **Step 1:** `git checkout -b fix/queue-reliability`
- [ ] **Step 2:** Run the SQL tests `up_next_stable_ids`, `up_next_procedures`, `up_next_positions` with this migration → each `ALL TESTS PASSED`.
- [ ] **Step 3:** `npx tsc --noEmit -p .` → clean.
- [ ] **Step 4: Commit** these three files plus the spec and this plan: `fix(up-next): keep unchanged cards on rebuild so Start never hits a vanished card`

### Task A2: Commit live-view catch-up

Already written (spec 2).

**Files (exist):** `src/features/queue/hooks/useLiveQueue.ts`, `src/features/queue/hooks/useLiveUpNext.ts`, `src/features/courts/hooks/useLiveCourts.ts`, `src/features/queue/components/UpNextPanel.tsx`

- [ ] **Step 1:** `npx vitest run src/features/queue src/features/courts` → pass.
- [ ] **Step 2:** `npx eslint` on the four files → only the two pre-existing `set-state-in-effect` errors (useLiveQueue:21, useLiveCourts:52).
- [ ] **Step 3: Commit** `fix(live): re-read line, courts and Up Next after reconnect or wake`

### Task A3: No-show keeps their place

**Files:**
- Create: `supabase/migrations/20261206130000_no_show_keeps_place.sql`
- Modify: `supabase/tests/swap_match_player.test.sql` (test 1)
- Modify: `src/features/admin/components/AdminRulesGuide.tsx:105-108`

- [ ] **Step 1:** In test 1, change the comment to "the no-show goes on a break and keeps their place". Flip assertion `1d` to `q1.joined_at < q6.joined_at`.
- [ ] **Step 2:** Run it without the migration → `FAIL 1d`.
- [ ] **Step 3:** Write the migration as `create or replace` of the **live** `swap_match_player` (read it with `pg_get_functiondef`). Remove only `joined_at = clock_timestamp(), ` from the `p_out` update. Keep `p_window_minutes` (it is removed in a later release) and keep the grants.
- [ ] **Step 4:** Re-run `swap_match_player` and `court_player_actions` tests with the migration → `ALL TESTS PASSED`.
- [ ] **Step 5:** AdminRulesGuide copy ends: "the next person in line takes their place, and the no-show keeps their spot until they tap I'm back."
- [ ] **Step 6: Commit** `fix(no-show): the no-show keeps their place in line`

### Task A4: Game-start record

**Files:**
- Create: `supabase/migrations/20261206140000_game_start_failed_event.sql` (re-create `session_events_type_check` from its live definition, adding `'game_start_failed'`)
- Modify: `src/types/database.types.ts` (`SessionEventType` adds `"game_start_failed"`)
- Modify: `src/features/queue/upNext/types.ts`
- Modify: `src/features/queue/api/upNextActions.ts` (`startOnCourt`, `sendUpNextToCourt`, `startChosenPlayers`, `logGameStarted`)
- Modify: `src/features/queue/api/queueActions.ts` (`fillOpenCourts` passes `source: "fill"`; `callNextUp`'s own `game_started` gets `source: "call_next"`)
- Modify: `src/features/activity/utils/describeEvent.ts`, `src/features/activity/describeEvent.test.ts`; the player feed and `AdminAuditView`
- Test: `src/features/queue/upNextActions.test.ts`

**Interfaces:**
- Produces (in `upNext/types.ts`): `export type GameStartSource = "card" | "chosen" | "call_next" | "fill";`
- `sendUpNextToCourt(sessionId, cardId, courtId, options?: { refresh?: boolean; source?: GameStartSource })`, where `source` defaults to `"card"`.
- `game_started.details` adds `{ source: GameStartSource; cardId: string | null; cardAuto: boolean | null }`.
- `game_start_failed.details = { source, cardId, courtId, code }`: `actorRole: "admin"`, written on any `start_match` error except `not_admin`.

- [ ] **Step 1:** Failing tests:
  - `describeEvent` gives a text for `game_start_failed`, and the player feed filter excludes it.
  - A pure `gameStartDetails(source, card)` returns the details shape above. Put it in `upNext/types.ts` and test it in `upNextActions.test.ts`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement. Read `is_auto` before calling `start_match`, because the card is deleted on start.
- [ ] **Step 4:** SQL: inserting a `game_start_failed` row succeeds with the migration (a one-off `do $$ … raise exception 'ALL TESTS PASSED'` block with the fixtures). Then `npx vitest run`, `npx tsc --noEmit -p .`.
- [ ] **Step 5: Commit** `feat(activity): record how each game started and every failed start`

### Task A5: Admins can pick an on-break player

**Files:**
- Create: `supabase/migrations/20261206150000_admin_pick_from_break.sql`
- Create: `supabase/tests/pick_from_break.test.sql`
- Modify: `src/features/queue/api/upNextActions.ts` (`startChosenPlayers`), `src/features/courts/api/courtPlayerActions.ts` (`replacePlayer`, `fillSlot`), `src/features/courts/hooks/useCourtActions.ts`
- Modify: `src/features/courts/components/ChoosePlayersSheet.tsx`, `src/features/queue/components/PlayerPickerSheet.tsx` (list on-break players under "On a break"; confirm before picking one)

**Interfaces:**
- SQL: add `p_from_break boolean default false` as the **last** parameter of `start_match`, `replace_match_player`, `fill_match_slot` and `_incoming_entry`.
  - Signatures change, so each one is `drop function` + `create function` from its **live** definition, with the same grants and revokes.
  - Existing calls without the parameter keep working.
- With `p_from_break = true`, an entry with status `on_break` counts as eligible exactly like `waiting`, and becomes `playing`.
  - `start_match`'s `line_changed` count accepts `on_break` too.
  - `player_busy` and `not_waiting` (not in the line) are unchanged.
- App:
  - `startChosenPlayers(sessionId, courtId, teamA, teamB, options?: { fromBreak?: boolean })`
  - `replacePlayer(matchId, outId, inId, options?: { fromBreak?: boolean })`
  - `fillSlot(matchId, team, playerId, options?: { fromBreak?: boolean })`
  - The client sets `fromBreak: true` only after the admin confirms.
- Copy: `{name} is on a break. Put them in anyway?`, buttons `Put in` / `Cancel`.

- [ ] **Step 1: Failing SQL tests** in `pick_from_break.test.sql`:
  - `start_match` with an on-break player: refused (`line_changed`) without the flag; with it, the game starts and the entry is `playing`.
  - `replace_match_player` and `fill_match_slot` with an on-break player: refused (`not_waiting`) without the flag; accepted with it.
  - With the flag, a player in a live game is still refused (`player_busy`), and a player not in the line is still refused.
  - Undo of a Replace-from-break restores `on_break`.
  - The old call shapes, without the new parameter, still work.
- [ ] **Step 2:** Run without the migration → FAIL.
- [ ] **Step 3:** Write the migration; then the app options and the sheets.
- [ ] **Step 4:** SQL test → `ALL TESTS PASSED`. Re-run `start_match`, `court_player_actions`, `up_next_procedures` and `swap_match_player` tests with all Release A migrations → pass. Then `npx vitest run`, `npx tsc --noEmit -p .`. Preview the sheets locally.
- [ ] **Step 5: Commit** `feat(courts): admins can put an on-break player straight in, after a confirm`

### Task A6: Ship Release A

- [ ] **Step 1:** Run all checks: `npx vitest run`, `npx tsc --noEmit -p .`, `npx eslint` (no new errors), and every SQL test with the four new migrations → `ALL TESTS PASSED`.
- [ ] **Step 2: Ask the owner for OK.** Then, outside a session, apply `20261206120000`, `20261206130000`, `20261206140000` and `20261206150000`. Rename the local files to the recorded versions and commit.
- [ ] **Step 3:** Re-run the audit integrity query → empty. The checks:
  - no `playing` entry without a live game
  - no live player without a `playing` entry
  - no occupied court without a live game
  - no card player who isn't waiting
- [ ] **Step 4:** Merge to `master` and push (if refused in auto mode, give the owner the command).
- [ ] **Step 5:** After the next real session, query the `game_started` sources and `game_start_failed` events and report them to the owner. Release B waits for this.

---

# Release B: fairness

### Task B1: Games waited and one line builder

**Files:**
- Create: `src/features/queue/matchmaking/line.ts`, `src/features/queue/matchmaking/line.test.ts`
- Modify: `src/features/queue/matchmaking/types.ts` (`MatchStart`; `LineEntry.gamesWaited?: number`)
- Modify: `src/features/queue/api/matchmakingData.ts` (`loadSessionStarts`)
- Modify (use `toLineEntries`): `queueActions.ts` `callNextUp`, `upNextActions.ts` `refreshUpNext`, `courtPlayerActions.ts` `bestFor`, `SessionQueueLiveBoard.tsx` preview, `CourtCard.tsx` Auto-pick preview
- Modify: the session page loader and `SessionDetailView.tsx` (initial starts; `useSessionStarts`)

**Interfaces:**
```ts
// matchmaking/types.ts
export interface MatchStart { matchId: string; startedAt: string; playerIds: string[] }
// matchmaking/line.ts
export interface LineRow { player_id: string; group_id: string | null; joined_at: string; rating: number | null }
export function gamesWaited(playerId: string, waitingSince: string, starts: MatchStart[]): number;
export function toLineEntries(rows: LineRow[], ctx: { arrivals?: ReadonlyMap<string, string> | Record<string, string>; starts?: MatchStart[] }): LineEntry[];
export function mergeStarts(initial: MatchStart[], liveCourts: { current_match?: { id: string; started_at: string; players?: { player_id: string }[] } | null }[]): MatchStart[];
// matchmakingData.ts
export async function loadSessionStarts(supabase, sessionId: string): Promise<MatchStart[]>; // every match of the session, any status
// SessionDetailView (or a hook file beside useLiveCourts)
export function useSessionStarts(initial: MatchStart[], liveCourts: ActiveCourtView[]): MatchStart[];
```
- `toLineEntries` keeps row order and sets `arrivedAt` (arrival, else `joined_at`).
- `gamesWaited` is set only when `starts` is given.
- The court-card preview gets the starts from the session page. The tablet desk passes none, so the rule is skipped there (Review Focus).

- [ ] **Step 1: Failing tests** in `line.test.ts`:
  - `counts starts after joining, not own games`: joined T; starts at T−1 (no), T+1 (yes), T+2 with the player in it (no) → 1.
  - `session start is 0 for everyone`: no starts after any `joined_at` → all 0.
  - `move back keeps order`: B `joined_at` = A + 1 s → `gamesWaited(B) <= gamesWaited(A)`.
  - `toLineEntries without starts leaves gamesWaited undefined`.
  - `mergeStarts adds live matches once`: the same `matchId` in initial and live → one entry.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement, then replace the five hand-built line mappings with `toLineEntries`. Each caller loads or passes the starts.
- [ ] **Step 4:** `npx vitest run`, `npx tsc --noEmit -p .` → pass; no behaviour change yet (all existing matchmaking tests unchanged).
- [ ] **Step 5: Commit** `refactor(queue): one line builder with games waited`

### Task B2: Game-mode rule table, candidate pipeline, rest in turn, no replay

**Files:**
- Create: `src/features/queue/matchmaking/policy.ts`, `src/features/queue/matchmaking/rest.ts`, `src/features/queue/matchmaking/rest.test.ts`
- Modify: `matchmaking/index.ts` (`StrategyCtx.candidates`), `matchmaking/scoring.ts` (`buildCtx`), `matchmaking/types.ts` (`settings.restRule?: boolean`)
- Modify: strategies `balanced.ts`, `fifo.ts`, `socialMix.ts`, `winnersLosers.ts`, `skillSeparated.ts`, `winnersStay.ts` (use `ctx.candidates(requireFirst)` instead of `enumerateOptions(ctx.window, requireFirst)`; `kingQueen.ts` keeps its own options)
- Modify: `src/lib/utils.ts` `parseSessionMetadata` (`restRule: boolean`, `false` only for `[rest_rule:off]`), plus every place that passes `settings` to `decide`/`buildAutoCards`

**Interfaces:**
```ts
// policy.ts
export interface StylePolicy { restRule: boolean; avoidReplay: boolean }
export const STYLE_POLICY: Record<MatchingStyle, StylePolicy>; // exhaustive; values per spec 8
// rest.ts
export function restFilter(options: Option[], input: MatchmakingInput, gamesAhead: Map<string, number>): Option[];
export function isSameFourReplay(players: string[], history: PastGame[]): boolean;
export const FAIRNESS_BAND = 0.5;
// index.ts
export interface StrategyCtx { /* existing */ candidates(requireFirst: boolean): Option[] }
```
- `candidates` = `enumerateOptions(window, requireFirst)`, then `restFilter` when `STYLE_POLICY[style].restRule && settings.restRule !== false`.
- `restFilter` applies three filters in order. Each returns its input unchanged when it would leave nothing.
  1. **Waited games:** drop an option if a window entry outside it has `gamesWaited` greater than the smallest `gamesWaited` among its four. Entries without `gamesWaited` never trigger this.
  2. **Replay:** if `avoidReplay`, drop the options for which `isSameFourReplay` is true.
  3. **Fairness:** keep the options whose `fairnessCost(four, gamesAhead)` is within `FAIRNESS_BAND` of the minimum.
- `isSameFourReplay`: all four share the same latest game by `endedAt`, and that game had exactly these four.

- [ ] **Step 1: Failing tests** (`testHelpers` entries with `gamesWaited`):
  - `waited longest plays first`: p1, p2 have waited 1 game, p3–p6 0; p2 rating 5, others 3 → balanced picks both p1 and p2.
  - `equal wait keeps today's choice`: everyone 0 → the same decision as with `gamesWaited` removed.
  - `late arriver doesn't play every game`: history gives p2, p3 four games each; p4 one game but arrived late (`arrivedAt` after those games); all waited 0 → p4 is not forced in over the band.
  - `same four don't replay while others wait`: the last game was p1–p4; line p1–p6 → not exactly {p1..p4}. Line p1–p4 only → {p1..p4}.
  - `pair with a shorter-waiting partner still plays`: p1 (waited 1) paired with p6 (0) → a decision with p1 and p6, not a hold.
  - `rule off by table`: skill_separated, king_queen and winners_stay give the same decision with or without `gamesWaited`.
  - `rule off by session`: `settings.restRule = false` → same as without `gamesWaited`.
  - `parseSessionMetadata('[rest_rule:off]').restRule === false`; default `true`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npx vitest run src/features/queue` → pass. If an existing test asserted a choice that the rule now overrides, update it and name it in the commit body.
- [ ] **Step 5: Commit** `feat(matchmaking): game-mode rule table; longest waiting plays first, no same-four replays`

### Task B3: One picker for refills and Auto-pick

**Files:**
- Modify: `src/features/queue/upNext/buildCards.ts` (`pickReplacement`)
- Modify: `src/features/courts/utils/courtRules.ts` (`selectCourtReplacement` waiting rows gain `gamesWaited?: number`; still uses `pickReplacement`)
- Modify: `src/features/courts/api/courtPlayerActions.ts` `bestFor`, `CourtCard.tsx` previews (pass `gamesWaited` from B1)
- Test: `src/features/queue/upNext/buildCards.test.ts`, `src/features/courts/utils/courtRules.test.ts`

**Interfaces:** `pickReplacement` gains `style`-aware eligibility.
- When `STYLE_POLICY[style].restRule` and the candidates have `gamesWaited`, keep only the candidates with the maximum `gamesWaited`.
- The existing rules (unpaired only, not on a card, rating fit or first in line) then choose.

- [ ] **Step 1: Failing tests:**
  - Balanced: candidate A (waited 2, rating far off) vs B (waited 0, rating perfect) → A.
  - Same with `gamesWaited` missing → B (today's behaviour).
  - A paired candidate is never picked.
  - `selectCourtReplacement` gives the same answer as the server picker for the same input.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npx vitest run` → pass.
- [ ] **Step 5: Commit** `feat(courts): refills and Auto-pick follow the rest rule`

### Task B4: Up Next cards stay fixed

**Files:**
- Modify: `src/features/queue/upNext/buildCards.ts` (`planAutoCards`; `buildAutoCards` gains `cardCourts?: string[]`, so card i targets `cardCourts[i % len]`, default `courts`)
- Modify: `src/features/queue/upNext/buildCards.test.ts`
- Modify: `src/features/queue/api/upNextActions.ts` `refreshUpNext`

**Interfaces:**
```ts
export function planAutoCards(input: Parameters<typeof buildAutoCards>[0] & {
  /** Current auto cards in position order; [] = redraw everything (Rebuild). */
  existing: UpNextCard[];
}): AutoCard[];
```
- Walk `existing` while `kept < count`.
- Drop a card that has a player who is not in `line`, is in `exclude`, or is already used.
- Drop a full card that `isSameFourReplay` when other unused waiting players exist.
- Refill each empty slot with `pickReplacement` (`inCards` = used ∪ exclude). If a slot finds nobody, drop the card.
- Then append `buildAutoCards({ ...input, count: count - kept, exclude: exclude ∪ used, cardCourts })`.
  - Court-bound styles: `cardCourts` = courts without a kept bound card.
  - Other styles: `courts`.
- `refreshUpNext` passes `existing: options.reshuffle ? [] : cards.filter((c) => c.isAuto)`.

- [ ] **Step 1: Failing tests:**
  - `keeps a card whose players all still wait` (same teams and slots; new cards exclude them).
  - `refills only the missing slot`.
  - `drops the card when nobody can fill` (no card under 4 players).
  - `never uses hand-edited players`.
  - `rebuilds a same-four replay when others wait`, `keeps it when only those four wait`.
  - `existing [] equals buildAutoCards`.
  - `king/queen builds only for courts without a card` (kept card bound to c2 → the new card targets c1).
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npx vitest run`, `npx tsc --noEmit -p .` → pass.
- [ ] **Step 5: Commit** `feat(up-next): cards stay fixed; only an emptied slot is refilled`

### Task B5: Call next starts the court's Up Next card

**Files:**
- Modify: `src/features/queue/api/queueActions.ts` `callNextUp`
- Create: `src/features/queue/upNext/cardForCourt.ts`, `src/features/queue/upNext/cardForCourt.test.ts`
- Modify: `src/features/courts/components/StaffCourtMonitor.tsx` (message text only, if needed)

**Interfaces:**
- `cardForCourt(courtId: string, cards: UpNextCard[]): UpNextCard | null` returns, in position order, the card bound to `courtId`, else the first full unbound card. Never an incomplete card.
- `callNextUp(sessionId, courtId, _count?, _options?)` keeps its signature and return shape (`{ success, count, matchId }` or `{ error }`).
  - It picks the card with `cardForCourt` and starts it through `sendUpNextToCourt(..., { source: "call_next" })`.
  - If there is no card: `await refreshUpNext(sessionId)` and try once more.
  - Still none: `{ error: "No Up Next match is ready for this court yet." }`.
  - Remove its own `decide`/`start_match` path; `force` becomes unused (note it in the JSDoc).

- [ ] **Step 1: Failing tests** for `cardForCourt`:
  - A bound card wins over an earlier unbound one.
  - A card bound to another court is skipped.
  - An incomplete card is skipped.
  - No cards → null.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement and rewire `callNextUp`.
- [ ] **Step 4:** `npx vitest run`, `npx tsc --noEmit -p .` → pass. `grep -rn "start_match" src` shows only `upNextActions.ts`.
- [ ] **Step 5: Commit** `refactor(courts): Call next starts the Up Next card; cards are the one picker`

### Task B6: Session simulation test

**Files:**
- Create: `src/features/queue/simulation/simulateSession.ts`, `src/features/queue/simulation/simulateSession.test.ts`

**Interfaces:**
```ts
export interface SimConfig { players: number; courts: number; games: number; style: MatchingStyle; seed: string }
export interface SimResult {
  gamesPlayed: Map<string, number>;
  maxConsecutiveStartsWaited: number;   // most starts any player sat through in a row
  avoidableReplays: number;             // same-four replays chosen while others waited
}
export function simulateSession(config: SimConfig): SimResult;
```
- A pure loop over the real `planAutoCards`, `toLineEntries` and `seededRandom`:
  - Ratings are seeded in 2.5–4.5.
  - Each game lasts a seeded 8–15 minutes.
  - The earliest-ending court finishes first. Its four players are requeued at the back (in game order), and the court starts Up Next card 1 or its bound card.
- No database and no React.

- [ ] **Step 1: Tests**, each for `balanced` and `social_mixer`, with seeds `"a"` and `"b"`:
  - 14 players / 3 courts / 40 games: games played max − min ≤ 2; `maxConsecutiveStartsWaited` ≤ 2; `avoidableReplays` = 0.
  - 20 players / 3 courts / 40 games: max − min ≤ 2; `maxConsecutiveStartsWaited` ≤ 3; `avoidableReplays` = 0.
- [ ] **Step 2:** Run. If an invariant fails, **do not loosen the threshold**: report the failing seed and numbers to the owner and stop.
- [ ] **Step 3: Commit** `test(queue): simulated sessions guard rest and fairness`

### Task B7: Real position on players' phones

**Files:**
- Create: `src/features/queue/upNext/myStatus.ts`, `src/features/queue/upNext/myStatus.test.ts`
- Modify: `SessionQueueLiveBoard.tsx` (prop `upNextCards?: UpNextCard[]`; status line ~445-453), `SessionDetailView.tsx:~1800` (pass `upNextCards`)

**Interfaces:**
```ts
export type MyLineStatus =
  | { kind: "card"; match: number }   // match = card.position
  | { kind: "line"; place: number; afterCards: boolean }
  | null;
export function myLineStatus(playerId: string, queue: { player_id: string; status: string; joined_at: string }[], cards: UpNextCard[]): MyLineStatus;
```

- [ ] **Step 1: Failing tests:**
  - On the card at position 2 → `{ kind: "card", match: 2 }`.
  - Three waiting ahead, two of them on cards → `{ kind: "line", place: 2, afterCards: true }`.
  - An on-break player ahead isn't counted.
  - No cards → `afterCards: false`.
  - On break, playing or absent → `null`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement and render the spec 13 copy. Keep `myPosition` for `WaitCard`.
- [ ] **Step 4:** `npx vitest run`, `npx tsc --noEmit -p .`.
- [ ] **Step 5: Commit** `feat(queue): players see their real Up Next match or place`

### Task B8: Resting hint on the admin console

**Files:**
- Create: `src/features/sessions/utils/restSummary.ts`, `src/features/sessions/utils/restSummary.test.ts`
- Modify: `SessionConsoleBar.tsx` (props `activePlayerCount: number`, `sessionCourtCount: number`), `SessionDetailView.tsx:~1611`
  - `activePlayerCount` = entries with status `waiting` or `playing`.
  - `sessionCourtCount` = `parseSessionMetadata(...).courtCount ?? courts.length`.

**Interfaces:** `restSummary(activePlayers: number, courts: number): { resting: number; everyGames: number } | null`

- [ ] **Step 1: Failing tests:**
  - `(14,3)` → `{2,7}`
  - `(15,3)` → `{3,5}`
  - `(12,3)` → null
  - `(16,3)` → null
  - `(20,3)` → null
  - `(0,0)` → null
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement: `resting = active − 4 × courts`; return null unless `0 < resting < 4`; `everyGames = Math.round(active / resting)`. Render the spec 14 copy in muted console text, live sessions only. Preview it locally.
- [ ] **Step 4:** `npx vitest run`, `npx tsc --noEmit -p .`.
- [ ] **Step 5: Commit** `feat(console): show how often players rest when few are resting`

### Task B9: Admin actions always win (guard tests)

Tests only, pinning spec B0 so later changes can't erode it. Fix any code that fails them.

**Files:**
- Create: `src/features/queue/adminOverrides.test.ts`
- Create: `supabase/tests/admin_overrides.test.sql`

- [ ] **Step 1: Tests:**
  - `planAutoCards` never returns, edits or takes players from a hand-edited card, even when it holds players who waited 0 games while others waited 3.
  - `cardForCourt` returns a full hand-edited card when it is first in position, so Call next starts it as it is.
  - `restFilter` / `ctx.candidates` are not used by `startChosenPlayers`: assert by test that starting chosen players who just finished (`gamesWaited` 0) while others waited 3 succeeds. SQL: `start_match` with those players returns a `match_id`.
  - SQL: `replace_match_player` with a just-finished waiting player succeeds while longer-waiting players exist.
  - `refreshUpNext`-equivalent: a line move (bump) followed by a plan keeps hand-edited cards unchanged.
- [ ] **Step 2:** Run → pass (or fix the code that breaks a test, then pass).
- [ ] **Step 3: Commit** `test(queue): admin actions always override the automatic rules`

### Task B10: Ship Release B

- [ ] **Step 1:** Run all checks (vitest, tsc, eslint with no new errors, every SQL test).
- [ ] **Step 2:** Guide copy: in `guideData.ts` / `MatchStylesSection.tsx`, where picking is described, add "Whoever has waited the most games plays first; among equals, fairness, ratings and the mode decide." Mention the `[rest_rule:off]` escape for admins in `AdminRulesGuide`. Run `guideData.test.ts`.
- [ ] **Step 3:** No migrations in Release B. Merge to `master` and push (if refused in auto mode, give the owner the command).
- [ ] **Step 4:** After the first session on Release B, report from the game-start record:
  - how many games came from cards vs chosen players;
  - the start failures;
  - how many hand replaces and no-shows (compare with 24 across Nov 24 and Dec 1).
- [ ] **Step 5:** Update memory `queue-audit-2026-12-06.md`.
