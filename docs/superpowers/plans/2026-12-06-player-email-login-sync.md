# Player Email Login Sync Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Editing a player's email also gives them a working login at that email.

**Architecture:** One server module owns login operations and takes the Supabase admin client as an argument so it can be tested with a fake. A database trigger copies login email changes to the profile.

**Tech Stack:** Next.js server actions, Supabase Auth admin API, Postgres trigger, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-06-player-email-login-sync-design.md`

## Global Constraints

- Only the System Admin edits or resets; existing guards, rate limits and validation stay.
- Company domain is `dctechmicro.com`; starting password comes from `DEFAULT_PASSWORD`.
- `adminActions.ts` has uncommitted changes in `updatePlayerDetails`; this work replaces that block. Leave other uncommitted files alone.
- Read the relevant guide in `node_modules/next/dist/docs/` before writing code.
- Do not apply the migration to the live database, commit or push without the user's say-so.
- Release order: migration first, then the app.

## Review Focus

- Login service refuses the change (email taken, service error): nothing is written to the profile.
- Mixed-case or padded input: saved lowercase and trimmed; an unchanged address in other casing counts as unchanged.
- Guest edited with their placeholder email: name saves, login untouched.
- Placeholder employee saved without changing the email: no password set.
- Name save fails after the email changed: message says which part was saved.

---

### Task 1: Trigger that keeps `profiles.email` in step

**Files:**
- Create: `supabase/migrations/20261206111554_sync_profile_email.sql`
- Create: `supabase/tests/sync_profile_email.sql`

- [ ] **Step 1: Write the test script.** In one transaction ending in `rollback`: update one non-admin user's `auth.users.email` to `sync.test@dctechmicro.com` and raise unless `profiles.email` matches; then try setting it to another profile's email and raise unless it fails with `unique_violation` and both rows keep their values.
- [ ] **Step 2: Write the migration**

```sql
create or replace function public.sync_profile_email()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set email = lower(new.email), updated_at = now() where id = new.id;
  return new;
end;
$$;

revoke execute on function public.sync_profile_email() from public, anon, authenticated;

drop trigger if exists on_auth_user_email_changed on auth.users;
create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row when (old.email is distinct from new.email and new.email is not null)
  execute function public.sync_profile_email();
```

- [ ] **Step 3: Ask the user** before running anything against the live database; with approval, run migration plus test inside a rolled-back transaction first, then apply.

### Task 2: Company email rule

**Files:**
- Create: `src/lib/security/companyEmail.ts`, `src/lib/security/companyEmail.test.ts`

**Interfaces:**
- Produces: `COMPANY_EMAIL_DOMAIN = "dctechmicro.com"`, `isCompanyEmail(email: string): boolean`, `COMPANY_EMAIL_ERROR = "Use a @dctechmicro.com email address."`

- [ ] **Step 1: Failing test:** true for `juan@dctechmicro.com` and ` Juan@DCTechMicro.com `; false for `juan@gmail.com`, `guest_1@dctechmicro.local`, `juan@dctechmicro.com.ph`, `@dctechmicro.com`.
- [ ] **Step 2:** `npx vitest run src/lib/security/companyEmail.test.ts` fails.
- [ ] **Step 3:** Implement. Use it in `LoginForm.tsx` (domain constant) only if it adds no server import; leave other hardcoded uses.
- [ ] **Step 4:** Test passes.

### Task 3: Account module

**Files:**
- Rename: `src/features/players/server/createPlayer.ts` → `playerAccount.ts` (update imports in `adminActions.ts`, `queueActions.ts`)
- Create: `src/features/players/server/playerAccount.test.ts`

**Interfaces:**
- Consumes: Task 2.
- Produces:
  - `createPlayerAccount(params)` unchanged, but a non-company `email` for a non-guest returns `{ error: COMPANY_EMAIL_ERROR }`.
  - `changeLoginEmail(admin: AdminClient, p: { userId: string; oldEmail: string; newEmail: string; isGuest: boolean; fullName: string }): Promise<{ error?: string; email: string }>` where `email` is the address now in force.
  - `resetToStartingPassword(admin: AdminClient, userId: string): Promise<{ error?: string; noAccount?: boolean }>`
  - `type AdminClient = ReturnType<typeof createAdminClient>`

Rules for `changeLoginEmail`: compare trimmed lowercase; unchanged → no call, return old email; changed for a guest → no call, error `Guests can't have an email or sign in.`; non-company → `COMPANY_EMAIL_ERROR`; otherwise `updateUserById(userId, { email, email_confirm: true, user_metadata: { full_name } })`, adding `password: DEFAULT_PASSWORD, app_metadata: { must_change_password: true }` when `oldEmail` ends `@dctechmicro.local`.

- [ ] **Step 1: Failing tests** with a fake `{ auth: { admin: { updateUserById: vi.fn() } } }`:
  - correction: called with the new email and **no** `password` key
  - placeholder → real: called with `password: DEFAULT_PASSWORD` and the flag
  - unchanged (other casing), guest or placeholder saved unchanged: not called, no error
  - guest given a new email: not called, returns the guest error
  - non-company: not called, returns `COMPANY_EMAIL_ERROR`
  - service says already registered: error `"<email>" already has an account.`, returned email is the old one
  - reset: sends the starting password and flag; a "user not found" error sets `noAccount`
- [ ] **Step 2:** `npx vitest run src/features/players/server` fails.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Tests pass.

### Task 4: Wire up the edit, reset and screen

**Files:**
- Create: `src/features/admin/utils/displayName.ts`, `displayName.test.ts`
- Modify: `adminActions.ts` (`updatePlayerDetails`, `resetPlayerPassword`), `AdminDashboard.tsx` (edit modal), `guideData.ts` (the System Admin entry)

**Interfaces:**
- Consumes: `changeLoginEmail`, `resetToStartingPassword`.
- Produces: `nextDisplayName(old: { fullName: string | null; displayName: string | null }, newFullName: string): string`; `updatePlayerDetails` returns `{ success: true, player: { full_name, display_name, email } }` or `{ error }`.

- [ ] **Step 1: Failing test:** `("Ana Lim","Ana Lim")→new`, `("Ana Lim",null)→new`, `("Bo (Guest)","Bo")→new` without the suffix, `("Ana Lim","Annie")→"Annie"`.
- [ ] **Step 2:** Run it, expect failure; implement; expect pass.
- [ ] **Step 3: `updatePlayerDetails`**
  - Read `email, full_name, display_name, is_guest`; return an error if that fails.
  - Remove the `ilike` duplicate check (the login service and unique index refuse duplicates exactly).
  - Call `changeLoginEmail` first; on error return it, writing nothing.
  - Update only `full_name`, `display_name`, `updated_at`. On failure after an email change: `Email saved, but the name couldn't be updated: <message>`.
  - Remove the create-if-missing fallback: `profiles_id_fkey` references `auth.users(id)`, so a profile always has a login.
- [ ] **Step 4:** `resetPlayerPassword` uses `resetToStartingPassword`, keeping its current messages.
- [ ] **Step 5: Screen:** update the row from the returned `player`; replace the helper text under the email field with "Changing this changes what they sign in with. If someone else has been using this account, also use Reset password."; add company-only wording to the guide entry.
- [ ] **Step 6: Verify:** `npm test`, `npx tsc --noEmit`, `npx eslint src` — report any failures that predate this work separately.
