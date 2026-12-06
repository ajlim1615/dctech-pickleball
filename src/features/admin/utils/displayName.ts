const withoutGuestSuffix = (name: string) => name.replace(/\s*\(Guest\)$/, "");

/** The display name follows a renamed player only while it still matched; a nickname is kept. */
export function nextDisplayName(
  old: { fullName: string | null; displayName: string | null },
  newFullName: string
): string {
  const { fullName, displayName } = old;
  const matched =
    !displayName || displayName === fullName || displayName === withoutGuestSuffix(fullName ?? "");
  return matched ? withoutGuestSuffix(newFullName) : displayName;
}
