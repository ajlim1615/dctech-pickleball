import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  canUseAdminFocusMode,
  getFocusModeStorageKey,
  readStoredFocusMode,
  subscribeFocusMode,
  writeStoredFocusMode,
} from "./focusMode";

describe("admin focus mode helpers", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal("window", {
      sessionStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => {
          store.set(key, value);
        },
        removeItem: (key: string) => {
          store.delete(key);
        },
      },
    });
  });

  it("allows focus mode only for admins on active sessions", () => {
    expect(canUseAdminFocusMode(true, "active")).toBe(true);
    expect(canUseAdminFocusMode(true, "scheduled")).toBe(false);
    expect(canUseAdminFocusMode(true, "completed")).toBe(false);
    expect(canUseAdminFocusMode(true, "cancelled")).toBe(false);
    expect(canUseAdminFocusMode(false, "active")).toBe(false);
  });

  it("persists and clears focus mode per session in sessionStorage", () => {
    const sessionId = "session-123";
    expect(getFocusModeStorageKey(sessionId)).toBe("dctech_admin_focus_session-123");
    expect(readStoredFocusMode(sessionId)).toBe(false);

    writeStoredFocusMode(sessionId, true);
    expect(readStoredFocusMode(sessionId)).toBe(true);
    expect(readStoredFocusMode("other-session")).toBe(false);

    writeStoredFocusMode(sessionId, false);
    expect(readStoredFocusMode(sessionId)).toBe(false);
  });

  it("notifies subscribers when focus mode changes", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeFocusMode(listener);

    writeStoredFocusMode("session-123", true);
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
    writeStoredFocusMode("session-123", false);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
