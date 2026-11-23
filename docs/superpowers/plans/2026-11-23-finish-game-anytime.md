# Admin Finish Game Anytime Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An admin can finish a game at any time by entering each team's final score (higher score wins). This is not blocked by the session's point rule ("Playing first to 11").

**Architecture:** One pure function, `resolveFinish`, in `scoring.ts` decides the winner and the saved score for every finish. The server (`finalizeMatch`) and the dialog both call it, so they cannot disagree. Early finishes are stored with a `finish_reason` on the match row, set in the same `finish_match` transaction. The normal Submit path keeps today's behavior. The UI adds one "Finish game" button and one dialog, shared by both court views.

**Tech Stack:** Next.js server actions, TypeScript, Zod, Supabase (`finish_match` RPC, one migration), Vitest.

**Scope — what this plan does NOT do:**
- No time limit, no timer.
- No tie handling. A tied score is rejected; the admin changes the score first.
- No ranked early finishes (see Decisions).
- No change to the normal Submit path or its 99-point schema limit.

## Global Constraints

- Admin-only: `finalizeMatch` already calls `requireAdminUser()`. Keep it. Non-admins never see the button or dialog, including in `StaffCourtMonitor`.
- The server decides the winner and the saved score. The client's winner is never trusted.
- Normal finish (Submit result, point rule) behaves exactly as today.
- Blur or Enter in a score box never calls `finalizeMatch`. Only the Submit or Finish game button does.
- Typed and early-finish scores are whole numbers from 0 to `TYPED_SCORE_MAX` (15). The constant lives in `scoring.ts`. Only typing and early finish use it. Normal finishes keep the existing 0–99 schema limit.

## Decisions

These are the defaults this plan uses. Each is a single line to change.

1. **Ranked sessions:** early finish is blocked (button hidden, server rejects). Reason: the rating formula is built around the target score, and rating changes are saved. Ranked support is a separate decision.
2. **Typed cap:** 15, as you chose. Typed scores above 15 are rejected, including in 21-point games. Note that the + button is not capped, so the two inputs can differ. Consider the cap later.
3. **Win/loss-only sessions:** early finish asks for the winning team only. The server saves the same 1–0 / 0–1 result used by normal win/loss games.
4. **Points sessions:** a 1–0 or 0–1 early finish is rejected, since that score means "win/loss" everywhere else in the app.

## Review Focus

1. **Deuce game finishes normally:** a normal Submit at 16–14 in a first-to-11 win-by-2 game still saves. Test in Task 1.
2. **Early finish on a ranked session:** rejected. Test in Task 1.
3. **Early finish at 1–0 in a points session:** rejected. Test in Task 1.
4. **Early finish in a win/loss session:** the chosen team wins and the saved score is the win/loss result. Test in Task 1.
5. **Tied early finish:** rejected with a clear message. Test in Task 1.
6. **Early-finished game can be corrected:** the correction screen accepts it. Test in Task 4.
7. **Two admins finish the same game:** the second gets "already saved", not a generic error. Test in Task 1.
8. **Typed input:** only whole numbers 0–15 are accepted; Escape cancels. Test in Task 3.

---

### Task 1: One resolver, used by the server

**Files:**
- Modify: `src/features/matches/utils/scoring.ts` — export `TYPED_SCORE_MAX = 15` and `resolveFinish`
- Modify: `src/features/matches/api/matchActions.ts` (`finalizeMatch`, ~lines 80–190)
- Modify: `src/lib/security/validation.ts` (`FinalizeMatchSchema`, ~line 58) — add optional `finishEarly` and `winner`; remove the unused `winningTeam` field (it allows `"draw"`, which the database enum does not have)
- Test: `src/features/matches/utils/scoring.test.ts` and `src/features/matches/api/finalizeMatch.test.ts` (mock `createClient` and `requireAdminUser`, following `resultCorrection.test.ts`)

**Interfaces:**
- Produces:
  ```ts
  export type FinishReason = "normal" | "admin_early";
  export type FinishResult =
    | { ok: true; winner: ScoringTeam; savedA: number; savedB: number; finishReason: FinishReason }
    | { ok: false; error: string };

  export function resolveFinish(
    scoreA: number,
    scoreB: number,
    rule: ScoringRule,   // includes trackScores; ranked is checked by the caller
    options: { finishEarly: boolean; winner?: ScoringTeam | null; isRanked: boolean }
  ): FinishResult;
  ```
- Rules:
  - `finishEarly: false` → exactly today's `getWinner` check, same error text. Returns `finishReason: "normal"`.
  - `finishEarly: true`:
    - `isRanked` → error "Early finish is not available on ranked sessions."
    - `trackScores: false` → `winner` required; saved score is `resultOnlyScore(winner)`.
    - Points session: scores must be integers 0–`TYPED_SCORE_MAX`; equal scores → "Scores are tied. Change the score before finishing."; saved score is the typed score; if the saved score is 1–0 or 0–1 → "A 1–0 score is only for win/loss sessions."
    - Otherwise the higher score wins.

- [ ] **Step 1: Write failing tests**
  - Normal finish 16–14 in win-by-2 → still saves (`p_winning_team: "team_a"`).
  - Normal finish 7–6 → unchanged error.
  - `finishEarly`, 7–6 → winner A, saved 7–6.
  - `finishEarly`, 3–9 → winner B.
  - `finishEarly`, 6–6 → tied error.
  - `finishEarly`, 16–5 → "Scores can be at most 15."
  - `finishEarly`, 1–0 in points session → rejected.
  - `finishEarly`, ranked session → rejected.
  - `finishEarly`, win/loss session, winner "B" → saved 0–1, winner B.
  - `finishEarly`, win/loss session, no winner → error.
  - Match already saved → "This game was already saved."
  - RPC returns the "not live" error → friendly "already saved" message (check the code that `gameStateErrorMessage` maps it to).
- [ ] **Step 2: Run, confirm FAIL.** `npx vitest run src/features/matches`
- [ ] **Step 3: Implement `resolveFinish`** in `scoring.ts`, reusing `getWinner`, `resultOnlyScore`, and `isResultOnlyScore`. Then have `finalizeMatch` call it once, passing `finishEarly`, `winner`, and `isRanked` (from `parseSessionMetadata`). Use its `savedA`/`savedB` for the RPC, not the raw input.
- [ ] **Step 4: Run, confirm PASS.** Also run `resultCorrection.test.ts`.
- [ ] **Step 5: Commit.** `git commit -m "feat(matches): one resolver for normal and admin early finishes"`

---

### Task 2: Store the finish reason

**Files:**
- Create: `supabase/migrations/<timestamp>_finish_reason.sql`
- Create: `supabase/rollback/<timestamp>_finish_reason_down.sql`
- Modify: `src/features/matches/api/matchActions.ts` (`finish_match` call, ~line 140)
- Test: `supabase/tests/finish_match.test.sql` (add cases)

**Interfaces:**
- Produces: `matches.finish_reason text not null default 'normal' check (finish_reason in ('normal','admin_early'))`; `finish_match` gains a trailing parameter `p_finish_reason text default 'normal'`.

- [ ] **Step 1: Write the migration.** Add the column. Replace `finish_match` by copying its current definition from `supabase/migrations/20261118084927_court_player_actions.sql` and changing only the new parameter and the update that sets the column. Re-issue the `revoke`/`grant` for the new signature. Keep the old signature working by leaving the default in place.
- [ ] **Step 2: Write the rollback** (drop the column and restore the old function).
- [ ] **Step 3: SQL tests.** Add cases: a normal finish stores `'normal'`; an `admin_early` finish stores `'admin_early'`; an invalid reason is rejected by the check.
- [ ] **Step 4: Wire it.** Pass `p_finish_reason` from `finalizeMatch` using `FinishResult.finishReason`.
- [ ] **Step 5: Verify** with the project's existing SQL test command, then `npx vitest run`.
- [ ] **Step 6: Commit.** `git commit -m "feat(db): record how a game was finished"`

---

### Task 3: "Finish game" button, dialog, and typed scores

**Files:**
- Create: `src/features/courts/components/FinishGameDialog.tsx` — shared dialog
- Create: `src/features/courts/components/ScoreInput.tsx` — shared typed score box
- Create: `src/features/courts/utils/parseTypedScore.ts` — pure parser (tests alongside)
- Modify: `src/features/courts/components/CourtCard.tsx` (score display ~lines 480–520; action area ~lines 655–690)
- Modify: `src/features/courts/components/StaffCourtMonitor.tsx` (score display ~lines 340–420; finalize area ~lines 270–300 and 649–690)

**Interfaces:**
- Consumes: `resolveFinish` (Task 1) for the dialog's winner preview and error text, and `finalizeMatch(matchId, a, b, { finishEarly: true, winner })`.
- Produces: `parseTypedScore(input: string): number | null` (null = invalid); `<ScoreInput value onCommit disabled />`; `<FinishGameDialog open teamAScore teamBScore isWinLoss onConfirm onClose />`.

- [ ] **Step 1: Pure parser and its tests.** Accept whole numbers 0–`TYPED_SCORE_MAX`. Reject blanks, decimals, negatives, and anything above the cap.
- [ ] **Step 2: `ScoreInput`.** Tapping a team's score opens a numeric box (`inputMode="numeric"`, pre-filled, selected). Enter or blur commits a valid value; an invalid value reverts; Escape cancels. Disabled while a save is pending. It only sets the local score, like + and −.
- [ ] **Step 3: `FinishGameDialog`.** Shows the two scores (editable, via `ScoreInput`), the winner from `resolveFinish`, and its error text. For win/loss sessions, shows two buttons "Team 1 won" / "Team 2 won" instead of scores. Confirm is disabled until `resolveFinish` returns `ok`.
- [ ] **Step 4: Button.** "Finish game" appears for admins when a game is in progress and the session is not ranked. It sits below the normal Submit button and is never disabled by the point rule.
- [ ] **Step 5: Wire both views** to the dialog and to `finalizeMatch`. Reuse the existing double-tap guard and `flashCard` / `showNotice`.
- [ ] **Step 6: Verify.** `npx tsc --noEmit`, `npm run lint`, and `npx vitest run`. In the browser preview as a local admin: at 10–9, open "Finish game", set 11–9, confirm, and check the court frees and players return to the queue. Check 6–6 disables Confirm. Check that a staff (non-admin) account does not see the button. Screenshots for the PR.
- [ ] **Step 7: Commit.** `git commit -m "feat(courts): finish a game anytime and type scores"`

---

### Task 4: Corrections and the activity log

**Files:**
- Modify: `src/features/matches/utils/resultCorrection.ts` (`planResultCorrection`, ~lines 30–37)
- Modify: `src/features/matches/api/matchActions.ts` (`correctMatchResult`, ~line 308; `recordSessionEvent` after save, ~lines 167–186)
- Test: `src/features/matches/utils/resultCorrection.test.ts` (add cases)

- [ ] **Step 1: Correction.** When the match's `finish_reason` is `admin_early`, skip the point-rule check and accept any valid early score (run it through `resolveFinish` with `finishEarly: true`). Normal matches keep today's check.
- [ ] **Step 2: Activity log.** Add `finishReason` to the `game_result` detail. Confirm the event detail type accepts the new key.
- [ ] **Step 3: Tests.** A corrected early finish (7–6 → 8–6) succeeds; a corrected normal game at 7–6 still fails; the event detail carries `finishReason`.
- [ ] **Step 4: Commit.** `git commit -m "feat(matches): correct early-finished games; log finish reason"`

---

### Task 5: Feature flag and rollout

**Files:**
- Modify: `src/lib/` (feature flag, following the `SELF_BREAKS_ENABLED` pattern — find its file with a search before writing)
- Modify: `src/features/matches/api/matchActions.ts` (reject `finishEarly` when the flag is off)
- Modify: both court views (hide the button when the flag is off)

- [ ] **Step 1: Add `FINISH_EARLY_ENABLED`.** Read it the same way `SELF_BREAKS_ENABLED` is read. Default off until the browser check passes.
- [ ] **Step 2: Server check.** With the flag off, `finalizeMatch` rejects `finishEarly` with "Finish game is not turned on." Normal finishes are unaffected.
- [ ] **Step 3: Test** both states.
- [ ] **Step 4: Rollout.** Turn on in preview, run the browser check, then production. To roll back: set the flag off. Games already finished early keep `finish_reason = 'admin_early'`, so they can be found and corrected.
- [ ] **Step 5: Commit.** `git commit -m "feat(matches): feature flag for finish game anytime"`

---

### Task 6: Final verification

- [ ] **Step 1:** `npx vitest run` → all pass.
- [ ] **Step 2:** `npx tsc --noEmit` → no errors.
- [ ] **Step 3:** `npm run lint` → no new errors.
- [ ] **Step 4:** SQL tests for `finish_match` pass.
- [ ] **Step 5:** Preview run-through: a points game at 10–9 finished early at 11–9; a deuce game at 16–14 finished normally; a win/loss game finished by picking the winner; a ranked session shows no button; a staff account sees no button.
- [ ] **Step 6:** Open a PR against `master` with screenshots and the decisions list.

---

## Open Decisions (defaults used; change any of these)

1. Ranked early finish: blocked [default] or allowed (rated normally).
2. Typed cap: 15 [default], applies only to typing and early finish.
3. Win/loss sessions: pick the winning team [default].
4. Points sessions: 1–0 / 0–1 early finish rejected [default].
