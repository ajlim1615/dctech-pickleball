import { describe, it, expect } from "vitest";
import { nextDisplayName } from "./displayName";

describe("nextDisplayName", () => {
  it("follows the full name while they matched or it was empty", () => {
    expect(nextDisplayName({ fullName: "Ana Lim", displayName: "Ana Lim" }, "Ana Cruz")).toBe("Ana Cruz");
    expect(nextDisplayName({ fullName: "Ana Lim", displayName: null }, "Ana Cruz")).toBe("Ana Cruz");
  });

  it("drops the guest suffix", () => {
    expect(nextDisplayName({ fullName: "Bo (Guest)", displayName: "Bo" }, "Bob (Guest)")).toBe("Bob");
  });

  it("keeps a nickname", () => {
    expect(nextDisplayName({ fullName: "Ana Lim", displayName: "Annie" }, "Ana Cruz")).toBe("Annie");
  });
});
