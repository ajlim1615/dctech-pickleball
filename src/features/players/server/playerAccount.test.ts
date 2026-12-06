import { describe, it, expect, vi } from "vitest";
import { changeLoginEmail, resetToStartingPassword, createPlayerAccount, findEmailHolder, type AdminClient } from "./playerAccount";
import { DEFAULT_PASSWORD } from "@/lib/security/defaultPassword";
import { COMPANY_EMAIL_ERROR } from "@/lib/security/companyEmail";

function fake(error: { message: string } | null = null, loginEmail = "jaun@dctechmicro.com") {
  const updateUserById = vi.fn().mockResolvedValue({ data: {}, error });
  const getUserById = vi.fn().mockResolvedValue({ data: { user: { email: loginEmail } }, error: null });
  return { updateUserById, getUserById, admin: { auth: { admin: { updateUserById, getUserById } } } as unknown as AdminClient };
}

const base = { userId: "u1", isGuest: false, fullName: "Juan Cruz" };
const old = "jaun@dctechmicro.com";
const real = "juan@dctechmicro.com";
const placeholder = "guest_1@dctechmicro.local";

describe("changeLoginEmail", () => {
  it("corrects an email without touching the password", async () => {
    const { admin, updateUserById } = fake();
    const result = await changeLoginEmail(admin, { ...base, newEmail: " Juan@dctechmicro.com " });
    expect(result).toEqual({ email: real, changed: true });
    expect(updateUserById).toHaveBeenCalledWith("u1", {
      email: real,
      email_confirm: true,
      user_metadata: { full_name: "Juan Cruz" },
    });
  });

  it("gives a first real email the starting password", async () => {
    const { admin, updateUserById } = fake(null, placeholder);
    await changeLoginEmail(admin, { ...base, newEmail: real });
    expect(updateUserById.mock.calls[0][1]).toMatchObject({
      password: DEFAULT_PASSWORD,
      app_metadata: { must_change_password: true },
    });
  });

  it.each([
    ["same address, other casing", real, { newEmail: "JUAN@dctechmicro.com" }],
    ["guest unchanged", placeholder, { newEmail: placeholder, isGuest: true }],
    ["placeholder unchanged", placeholder, { newEmail: placeholder }],
  ])("leaves the login alone: %s", async (_name, loginEmail, params) => {
    const { admin, updateUserById } = fake(null, loginEmail);
    const result = await changeLoginEmail(admin, { ...base, ...params });
    expect(result.error).toBeUndefined();
    expect(updateUserById).not.toHaveBeenCalled();
  });

  it("refuses an email for a guest", async () => {
    const { admin, updateUserById } = fake(null, placeholder);
    const result = await changeLoginEmail(admin, { ...base, isGuest: true, newEmail: real });
    expect(result).toEqual({ error: "Guests can't have an email or sign in.", email: placeholder, changed: false });
    expect(updateUserById).not.toHaveBeenCalled();
  });

  it("refuses a non-company address", async () => {
    const { admin, updateUserById } = fake();
    const result = await changeLoginEmail(admin, { ...base, newEmail: "juan@gmail.com" });
    expect(result).toEqual({ error: COMPANY_EMAIL_ERROR, email: old, changed: false });
    expect(updateUserById).not.toHaveBeenCalled();
  });

  it("says when the email is already taken", async () => {
    const { admin } = fake({ message: "A user with this email address has already been registered" });
    const result = await changeLoginEmail(admin, { ...base, newEmail: real });
    expect(result).toEqual({ error: `"${real}" already has an account.`, email: old, changed: false });
  });

  it("passes on any other service error", async () => {
    const { admin } = fake({ message: "boom" });
    const result = await changeLoginEmail(admin, { ...base, newEmail: real });
    expect(result).toEqual({ error: "The sign-in email couldn't be updated: boom", email: old, changed: false });
  });
});

describe("changeLoginEmail when the login account can't be read", () => {
  it("changes nothing", async () => {
    const { admin, getUserById, updateUserById } = fake();
    getUserById.mockResolvedValue({ data: { user: null }, error: { message: "down" } });
    const result = await changeLoginEmail(admin, { ...base, newEmail: real });
    expect(result.error).toBe("The sign-in account couldn't be read: down");
    expect(updateUserById).not.toHaveBeenCalled();
  });
});

describe("findEmailHolder", () => {
  function profiles(rows: { full_name: string | null }[]) {
    const limit = vi.fn().mockResolvedValue({ data: rows, error: null });
    const neq = vi.fn(() => ({ limit }));
    const ilike = vi.fn(() => ({ neq }));
    const client = { from: () => ({ select: () => ({ ilike }) }) } as unknown as AdminClient;
    return { client, ilike, neq };
  }

  it("names another player holding the address", async () => {
    const { client, neq } = profiles([{ full_name: "Juan Cruz" }]);
    expect(await findEmailHolder(client, real, "u1")).toBe("Juan Cruz");
    expect(neq).toHaveBeenCalledWith("id", "u1");
  });

  it("is null when nobody else has it", async () => {
    expect(await findEmailHolder(profiles([]).client, real, "u1")).toBeNull();
  });

  it("matches _ and % literally", async () => {
    const { client, ilike } = profiles([]);
    await findEmailHolder(client, "a_b%c@dctechmicro.com", "u1");
    expect(ilike).toHaveBeenCalledWith("email", "a\_b\%c@dctechmicro.com");
  });
});

describe("resetToStartingPassword", () => {
  it("sets the starting password and the change flag", async () => {
    const { admin, updateUserById } = fake();
    expect(await resetToStartingPassword(admin, "u1")).toEqual({});
    expect(updateUserById).toHaveBeenCalledWith("u1", {
      password: DEFAULT_PASSWORD,
      app_metadata: { must_change_password: true },
    });
  });

  it("flags a missing account", async () => {
    const { admin } = fake({ message: "User not found" });
    expect(await resetToStartingPassword(admin, "u1")).toEqual({ error: "User not found", noAccount: true });
  });
});

describe("createPlayerAccount", () => {
  it("refuses a non-company email before creating anything", async () => {
    const result = await createPlayerAccount({ fullName: "A B", displayName: "A B", email: "a@gmail.com", rating: 2 });
    expect(result).toEqual({ error: COMPANY_EMAIL_ERROR });
  });
});
