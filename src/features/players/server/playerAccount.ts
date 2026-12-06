import { randomBytes, randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { DEFAULT_PASSWORD } from "@/lib/security/defaultPassword";
import { COMPANY_EMAIL_ERROR, isCompanyEmail } from "@/lib/security/companyEmail";

// Every sign-in account operation lives here. Server-only: the callers must check who is acting first.

export type AdminClient = ReturnType<typeof createAdminClient>;

const PLACEHOLDER_DOMAIN = "@dctechmicro.local";
const alreadyTaken = (message: string) => /already|registered|exists/i.test(message);

/**
 * Creates a player who isn't signed up yet: a walk-in or a guest.
 *
 * Every profile must belong to a sign-in account (profiles.id references
 * auth.users), so this makes the account first; the handle_new_user trigger then
 * creates the profile, and we set the name and starting rating. With a company
 * email the person can sign in with the starting password and must change it;
 * without one (guests) the account gets a placeholder email and a random password
 * nobody knows, so it can't be used to sign in.
 *
 * Server-only: uses the service key, so callers must check who is acting first.
 */
export async function createPlayerAccount(params: {
  fullName: string;
  displayName: string;
  email?: string;
  rating: number;
  isGuest?: boolean;
}): Promise<{ id?: string; error?: string }> {
  const isGuest = Boolean(params.isGuest);
  const canSignIn = Boolean(params.email) && !isGuest;
  if (canSignIn && !isCompanyEmail(params.email!)) return { error: COMPANY_EMAIL_ERROR };
  const email = canSignIn
    ? params.email!
    : `guest_${randomUUID()}${PLACEHOLDER_DOMAIN}`;

  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: canSignIn ? DEFAULT_PASSWORD : randomBytes(24).toString("base64url"),
    email_confirm: true,
    app_metadata: canSignIn ? { must_change_password: true } : { guest: isGuest },
    user_metadata: { full_name: params.fullName },
  });
  if (error || !data.user) {
    const taken = alreadyTaken(error?.message ?? "");
    return { error: taken ? `"${email}" already has an account.` : `The player couldn't be added: ${error?.message}` };
  }

  // The trigger made the profile with defaults; set the real name, guest flag, and starting rating.
  const { error: profileError } = await admin
    .from("profiles")
    .update({
      full_name: params.fullName,
      display_name: params.displayName,
      skill_rating: params.rating,
      is_guest: isGuest,
      updated_at: new Date().toISOString(),
    })
    .eq("id", data.user.id);
  if (profileError) {
    await admin.auth.admin.deleteUser(data.user.id);
    return { error: `The player couldn't be added: ${profileError.message}` };
  }

  return { id: data.user.id };
}

/**
 * Moves a player's sign-in to a new email. The database copies it to the profile.
 * `email` in the result is the address in force afterwards.
 */
export async function changeLoginEmail(
  admin: AdminClient,
  p: { userId: string; newEmail: string; isGuest: boolean; fullName: string }
): Promise<{ error?: string; email: string; changed: boolean }> {
  const email = p.newEmail.trim().toLowerCase();
  // Judge the change against the login itself: a profile can be out of step with it.
  const { data, error: readError } = await admin.auth.admin.getUserById(p.userId);
  if (readError || !data.user) {
    return { error: `The sign-in account couldn't be read: ${readError?.message ?? "not found"}`, email, changed: false };
  }
  const oldEmail = (data.user.email ?? "").toLowerCase();
  const refuse = (error: string) => ({ error, email: oldEmail, changed: false });
  if (email === oldEmail) return { email: oldEmail, changed: false };
  if (p.isGuest) return refuse("Guests can't have an email or sign in.");
  if (!isCompanyEmail(email)) return refuse(COMPANY_EMAIL_ERROR);

  // A placeholder account has a random password nobody knows, so hand it the starting one.
  const firstRealEmail = oldEmail.endsWith(PLACEHOLDER_DOMAIN);
  const { error } = await admin.auth.admin.updateUserById(p.userId, {
    email,
    email_confirm: true,
    user_metadata: { full_name: p.fullName },
    ...(firstRealEmail && { password: DEFAULT_PASSWORD, app_metadata: { must_change_password: true } }),
  });
  if (error) {
    return refuse(
      alreadyTaken(error.message)
        ? `"${email}" already has an account.`
        : `The sign-in email couldn't be updated: ${error.message}`
    );
  }
  return { email, changed: true };
}

/** The name of another player whose profile already holds this email, ignoring case. */
export async function findEmailHolder(
  client: Pick<AdminClient, "from">,
  email: string,
  userId: string
): Promise<string | null> {
  const literal = email.replace(/[\%_]/g, "\$&");
  const { data } = await client.from("profiles").select("full_name").ilike("email", literal).neq("id", userId).limit(1);
  // A failed lookup is not a refusal: the database still blocks duplicates.
  return data?.length ? data[0].full_name || "another player" : null;
}

export async function resetToStartingPassword(
  admin: AdminClient,
  userId: string
): Promise<{ error?: string; noAccount?: boolean }> {
  const { error } = await admin.auth.admin.updateUserById(userId, {
    password: DEFAULT_PASSWORD,
    app_metadata: { must_change_password: true },
  });
  if (!error) return {};
  return { error: error.message, noAccount: /not.?found|user_not_found/i.test(error.message) };
}
