import type { Session } from "@/types";

const FOCUS_MODE_STORAGE_PREFIX = "dctech_admin_focus_";
const listeners = new Set<() => void>();

export function canUseAdminFocusMode(
  isAdmin: boolean,
  status: Session["status"]
): boolean {
  return isAdmin && status === "active";
}

export function getFocusModeStorageKey(sessionId: string): string {
  return `${FOCUS_MODE_STORAGE_PREFIX}${sessionId}`;
}

export function readStoredFocusMode(sessionId: string): boolean {
  if (!sessionId || typeof window === "undefined") return false;
  try {
    return window.sessionStorage.getItem(getFocusModeStorageKey(sessionId)) === "1";
  } catch {
    return false;
  }
}

export function writeStoredFocusMode(sessionId: string, enabled: boolean): void {
  if (!sessionId || typeof window === "undefined") return;
  try {
    if (enabled) {
      window.sessionStorage.setItem(getFocusModeStorageKey(sessionId), "1");
    } else {
      window.sessionStorage.removeItem(getFocusModeStorageKey(sessionId));
    }
  } catch {
    // Ignore storage quota or privacy-mode errors.
  }
  listeners.forEach((listener) => listener());
}

export function subscribeFocusMode(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
