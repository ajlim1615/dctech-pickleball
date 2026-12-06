# Player email edits keep the login in step

**Intent:** the System Admin can fix a wrong email, or add a missing one, and the player can then sign in with it.

## Behaviour

| Case | Result |
|---|---|
| Employee had a placeholder email (`guest_…@dctechmicro.local`, not a guest), a real one is added | Login gets that email and the starting password; `must_change_password` set |
| Wrong email corrected | Login moves to the new email; password and flag unchanged |
| Guest | Name can be edited; a changed email is refused with a message |
| New or changed email outside `@dctechmicro.com` | Refused, both when adding and editing a player |
| Email left unchanged | Login email and password untouched |
| Email already used by another account | Refused; nothing changes |
| Name changed | The display name follows only if it was empty or still matched the old name (ignoring a ` (Guest)` suffix); a nickname is kept |

- `profiles.email` follows `auth.users.email` through a database trigger, so the two change together or not at all. The app no longer writes `profiles.email` when editing.
- If the login email changes but the name save then fails, the error says the email was saved and the name was not.
- The edit screen says: if someone else has been using this account, also use Reset password.
- After saving, the dashboard shows the saved values.
- All login operations (create, change email, reset password) live in `src/features/players/server/playerAccount.ts`.

**Non-goals (separate tasks):** replacing the shared starting password (also typed into `clear_password_change_flag`), centralising the hardcoded System Admin email, an audit log of account changes.

## Approaches

1. **Admin edit changes the login; a trigger copies the email to the profile (chosen):** atomic, and covers future ways of changing an email. Needs a migration.
2. Two writes from the app with an undo on failure: no migration, but the undo can fail and every new caller must repeat it.
3. Edit, then use Reset password: easy to forget and fixes neither gap.
