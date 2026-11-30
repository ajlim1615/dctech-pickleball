const MONTH_KEY_REGEX = /^(\d{4})-(0[1-9]|1[0-2])$/;
const PHT_TIME_ZONE = "Asia/Manila";

const phtYearMonthFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: PHT_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
});

const monthLabelFormatter = new Intl.DateTimeFormat("en-US", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export function isValidMonthKey(value: string | null | undefined): value is string {
  return typeof value === "string" && MONTH_KEY_REGEX.test(value);
}

/** Current YYYY-MM calendar month in Philippine Standard Time (Asia/Manila, UTC+8). */
export function currentPhtMonthKey(now: Date = new Date()): string {
  const parts = phtYearMonthFormatter.formatToParts(now);
  const year = parts.find((p) => p.type === "year")?.value ?? "1970";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  return `${year}-${month}`;
}

/** Half-open [since, until) ISO timestamps in +08:00 for a valid YYYY-MM month key. */
export function monthRangePht(monthKey: string): { since: string; until: string } | null {
  const match = MONTH_KEY_REGEX.exec(monthKey);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextMonthStr = String(nextMonth).padStart(2, "0");

  return {
    since: `${match[1]}-${match[2]}-01T00:00:00+08:00`,
    until: `${String(nextYear).padStart(4, "0")}-${nextMonthStr}-01T00:00:00+08:00`,
  };
}

/** Formats "2026-11" as "November 2026". Falls back to the raw string if invalid. */
export function formatMonthLabel(monthKey: string): string {
  const match = MONTH_KEY_REGEX.exec(monthKey);
  if (!match) return monthKey;
  const year = Number(match[1]);
  const month = Number(match[2]);
  return monthLabelFormatter.format(new Date(Date.UTC(year, month - 1, 1)));
}

/** Merges DB months with currentMonth, drops invalid/future keys, deduplicates, sorts desc. */
export function buildAvailableMonths(dbMonths: string[], currentMonth: string): string[] {
  const valid = new Set<string>();
  if (isValidMonthKey(currentMonth)) {
    valid.add(currentMonth);
  }
  for (const m of dbMonths) {
    if (isValidMonthKey(m) && (!isValidMonthKey(currentMonth) || m <= currentMonth)) {
      valid.add(m);
    }
  }
  return Array.from(valid).sort((a, b) => b.localeCompare(a));
}

/** Resolves a requested month key, falling back to currentMonth when invalid or in the future. */
export function resolveMonthKey(requested: string | null | undefined, currentMonth: string): string {
  if (isValidMonthKey(requested) && requested <= currentMonth) {
    return requested;
  }
  return currentMonth;
}

/** Ensures a valid past selectedMonth (even with 0 games) stays selectable in the month picker. */
export function mergeSelectableMonths(
  availableMonths: string[],
  selectedMonth: string,
  currentMonth: string,
): string[] {
  return buildAvailableMonths([...availableMonths, selectedMonth], currentMonth);
}
