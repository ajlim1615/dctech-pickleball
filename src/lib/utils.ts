import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { DEFAULT_SKILL_SPREAD } from "@/features/queue/matchmaking";
import type { MatchingStyle } from "@/features/queue/matchmaking";
import { ALL_MATCHING_STYLES } from "@/features/queue/constants/matchingStyles";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatRating(rating: number | string | null | undefined): string {
  if (rating === null || rating === undefined) return "3.00";
  const num = typeof rating === "string" ? parseFloat(rating) : rating;
  return isNaN(num) ? "3.00" : num.toFixed(2);
}

export function formatScore(teamAScore: number, teamBScore: number): string {
  return `${teamAScore} - ${teamBScore}`;
}

const SESSION_META_TAG_REGEX =
  /\s*\[(?:matching_mode|ranked|target_points|win_by|scoring|skill_spread|courts|partners|court_names|event_details):[^\]]+\]/gi;

export interface SessionEventDetails {
  /** Dress code or color theme for everyone, e.g. "Gray or Pink" */
  theme?: string;
  /** Dress code or color theme for men (when split by Men / Women), e.g. "Blue" */
  themeMen?: string;
  /** Dress code or color theme for women (when split by Men / Women), e.g. "Pink" */
  themeWomen?: string;
  /** Entry or court fee, e.g. "Free", "₱150 / player" */
  fee?: string;
  /** Account name for payment, e.g. "Juan Dela Cruz" */
  paymentName?: string;
  /** Account number or payment instructions, e.g. "GCash 0917-xxx-xxxx or Pay on site" */
  paymentInfo?: string;
  /** Public HTTPS URL of an uploaded payment QR code image */
  paymentQrUrl?: string;
  /** Included items/perks, e.g. ["Court fee", "Pickleballs", "Drinking water"] */
  inclusions?: string[];
  /** What players should bring, e.g. "Own paddle, court shoes, towel" */
  whatToBring?: string;
  /** Sponsor name, e.g. "DC TECH MICRO SERVICES, INC." */
  sponsor?: string;
}

export function parseInclusionsInput(raw: string | string[] | null | undefined): string[] {
  if (!raw) return [];
  const pieces = Array.isArray(raw) ? raw : typeof raw === "string" ? raw.split(/[\n,]+/) : [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of pieces) {
    if (typeof item !== "string") continue;
    const cleaned = item.trim();
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
  }
  return out;
}

function sanitizeHttpUrl(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 500) return "";
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? trimmed : "";
  } catch {
    return "";
  }
}

export function normalizeEventDetails(
  input: SessionEventDetails | null | undefined
): SessionEventDetails {
  if (!input) return {};
  const out: SessionEventDetails = {};
  const theme = typeof input.theme === "string" ? input.theme.trim() : "";
  const themeMen = typeof input.themeMen === "string" ? input.themeMen.trim() : "";
  const themeWomen = typeof input.themeWomen === "string" ? input.themeWomen.trim() : "";
  const fee = typeof input.fee === "string" ? input.fee.trim() : "";
  const paymentName = typeof input.paymentName === "string" ? input.paymentName.trim() : "";
  const paymentInfo = typeof input.paymentInfo === "string" ? input.paymentInfo.trim() : "";
  const paymentQrUrl = sanitizeHttpUrl(input.paymentQrUrl);
  const whatToBring = typeof input.whatToBring === "string" ? input.whatToBring.trim() : "";
  const sponsor = typeof input.sponsor === "string" ? input.sponsor.trim() : "";
  const inclusions = Array.isArray(input.inclusions) ? parseInclusionsInput(input.inclusions) : [];

  if (theme) out.theme = theme;
  if (themeMen) out.themeMen = themeMen;
  if (themeWomen) out.themeWomen = themeWomen;
  if (fee) out.fee = fee;
  if (paymentName) out.paymentName = paymentName;
  if (paymentInfo) out.paymentInfo = paymentInfo;
  if (paymentQrUrl) out.paymentQrUrl = paymentQrUrl;
  if (inclusions.length > 0) out.inclusions = inclusions;
  if (whatToBring) out.whatToBring = whatToBring;
  if (sponsor) out.sponsor = sponsor;
  return out;
}

export function hasEventDetails(details: SessionEventDetails | null | undefined): boolean {
  if (!details) return false;
  return Boolean(
    details.theme ||
      details.themeMen ||
      details.themeWomen ||
      details.fee ||
      details.paymentName ||
      details.paymentInfo ||
      details.paymentQrUrl ||
      (details.inclusions && details.inclusions.length > 0) ||
      details.whatToBring ||
      details.sponsor
  );
}

export function parseEventDetails(raw: string | null | undefined): SessionEventDetails {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(decodeURIComponent(raw));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return normalizeEventDetails(parsed as SessionEventDetails);
  } catch {
    return {};
  }
}

export function encodeEventDetailsTag(details: SessionEventDetails | null | undefined): string {
  const normalized = normalizeEventDetails(details);
  if (!hasEventDetails(normalized)) return "";
  return `[event_details:${encodeURIComponent(JSON.stringify(normalized))}]`;
}

export function cleanSessionDescription(description?: string | null): string {
  if (!description) return "";
  return description.replace(SESSION_META_TAG_REGEX, "").trim();
}

/** Preserves existing `[tag:...]` metadata when updating the user-facing session description. */
export function mergeSessionDescription(
  existingDescription: string | null | undefined,
  newUserDescription: string
): string {
  const clean = newUserDescription.trim();
  const tags = (existingDescription?.match(SESSION_META_TAG_REGEX) || [])
    .map((t) => t.trim())
    .join(" ");
  if (clean && tags) return `${clean} ${tags}`;
  return clean || tags;
}

/** Courts a session uses: 1–12, or null when the session never set one (older sessions). */
export function parseCourtCount(raw: string | null | undefined): number | null {
  const n = parseInt(raw ?? "", 10);
  if (!Number.isFinite(n)) return null;
  return Math.min(12, Math.max(1, n));
}

/** Optional session player cap: integer in [2, 200], or null when blank/invalid. */
export function parseMaxPlayers(raw: string | null | undefined): number | null {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return null;
  const n = parseInt(trimmed, 10);
  if (!Number.isFinite(n)) return null;
  return Math.min(200, Math.max(2, n));
}

/** Max rating gap allowed on one court, clamped to [0.25, 2] and rounded to 2 decimals. */
export function parseSkillSpread(raw: string | null | undefined): number {
  const n = parseFloat(raw ?? "");
  if (!Number.isFinite(n)) return DEFAULT_SKILL_SPREAD;
  return Math.round(Math.min(2, Math.max(0.25, n)) * 100) / 100;
}

export function parseCourtNames(raw: string | null | undefined): Record<string, string> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(decodeURIComponent(raw));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: Record<string, string> = {};
    for (const [key, val] of Object.entries(parsed)) {
      if (typeof val === "string" && val.trim()) {
        out[key] = val.trim();
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function setSessionCourtNames(
  existingDescription: string | null | undefined,
  courtNames: Record<string, string>
): string {
  const cleaned = Object.fromEntries(
    Object.entries(courtNames)
      .map(([k, v]) => [k, v.trim()])
      .filter(([, v]) => v.length > 0)
  );
  const withoutCourtNames = (existingDescription || "")
    .replace(/\s*\[court_names:[^\]]+\]/gi, "")
    .trim();
  const keys = Object.keys(cleaned);
  if (keys.length === 0) return withoutCourtNames;
  const tag = `[court_names:${encodeURIComponent(JSON.stringify(cleaned))}]`;
  return withoutCourtNames ? `${withoutCourtNames} ${tag}` : tag;
}

export function setSessionCourtCount(
  existingDescription: string | null | undefined,
  count: number
): string {
  const clamped = Math.min(12, Math.max(1, Math.round(count)));
  const withoutCourts = (existingDescription || "")
    .replace(/\s*\[courts:[^\]]+\]/gi, "")
    .trim();
  const tag = `[courts:${clamped}]`;
  return withoutCourts ? `${withoutCourts} ${tag}` : tag;
}

/**
 * The live courts under their names. A court renamed since the page loaded arrives
 * with its new name on the row, which beats the names the page loaded with. Names
 * follow the court, not its slot: removing a court moves the ones after it up.
 */
export function applyLiveCourtNames<T extends { id: string; name: string; sort_order?: number | null }>(
  live: T[],
  loaded: { id: string; name: string; sort_order?: number | null }[],
  courtNames?: Record<string, string>
): T[] {
  const shown = applySessionCourtNames(loaded, courtNames);
  const atLoad = new Map(loaded.map((c, i) => [c.id, { row: c.name, shown: shown[i].name }]));
  return live.map((c) => {
    const known = atLoad.get(c.id);
    return known && known.row === c.name && known.shown !== c.name ? { ...c, name: known.shown } : c;
  });
}

export function applySessionCourtNames<T extends { name: string; sort_order?: number | null }>(
  courts: T[],
  courtNames?: Record<string, string>
): T[] {
  if (!courtNames || Object.keys(courtNames).length === 0) return courts;
  return courts.map((court, index) => {
    const slot = String(court.sort_order ?? index + 1);
    const customName = courtNames[slot];
    return customName ? { ...court, name: customName } : court;
  });
}

/**
 * What one court was called in a session. The court rows carry the latest live
 * session's names, so a session that never named a court gets "Court N", not
 * another night's name.
 */
export function courtNameInSession(
  court: { name: string; sort_order?: number | null },
  sessionDescription?: string | null
): string {
  if (court.sort_order == null || sessionDescription == null) return court.name;
  return parseSessionMetadata(sessionDescription).courtNames[String(court.sort_order)] ?? `Court ${court.sort_order}`;
}

export function parseSessionMetadata(description?: string | null): {
  matchingMode: MatchingStyle;
  isRanked: boolean;
  targetPoints: number;
  winByTwo: boolean;
  /** false = win/loss only: admins just pick the winning team. */
  trackScores: boolean;
  skillSpread: number;
  /** Courts this session runs on; null for older sessions that never set one. */
  courtCount: number | null;
  /** Players may join with a partner (coworker or guest). Off unless the admin turns it on. */
  allowPartners: boolean;
  /** Per-session custom court names keyed by court slot ("1", "2", ...). */
  courtNames: Record<string, string>;
  /** Optional event logistics: theme, fee, payment info, inclusions, what to bring, sponsor. */
  eventDetails: SessionEventDetails;
  cleanDescription: string;
} {
  const desc = description || "";
  const matchingModeMatch = desc.match(/\[matching_mode:([^\]]+)\]/i);
  const rankedMatch = desc.match(/\[ranked:([^\]]+)\]/i);
  const targetPointsMatch = desc.match(/\[target_points:([^\]]+)\]/i);
  const winByMatch = desc.match(/\[win_by:([12])\]/i);
  const scoringMatch = desc.match(/\[scoring:(points|result)\]/i);
  const skillSpreadMatch = desc.match(/\[skill_spread:([^\]]+)\]/i);
  const courtsMatch = desc.match(/\[courts:(\d+)\]/i);
  const partnersMatch = desc.match(/\[partners:(true|false)\]/i);
  const courtNamesMatch = desc.match(/\[court_names:([^\]]+)\]/i);
  const eventDetailsMatch = desc.match(/\[event_details:([^\]]+)\]/i);

  const rawMode = matchingModeMatch ? matchingModeMatch[1].toLowerCase() : "balanced";
  const matchingMode: MatchingStyle = ALL_MATCHING_STYLES.includes(rawMode as MatchingStyle)
    ? (rawMode as MatchingStyle)
    : "balanced";
  const targetPoints = targetPointsMatch && targetPointsMatch[1] === "6" ? 6 : 11;

  return {
    matchingMode,
    isRanked: rankedMatch ? rankedMatch[1] !== "false" : true,
    targetPoints,
    // Older sessions have no tag: 11 pts was always win by 2, 6 pts first to 6.
    winByTwo: winByMatch ? winByMatch[1] === "2" : targetPoints !== 6,
    trackScores: scoringMatch ? scoringMatch[1].toLowerCase() !== "result" : true,
    skillSpread: parseSkillSpread(skillSpreadMatch ? skillSpreadMatch[1] : null),
    courtCount: parseCourtCount(courtsMatch ? courtsMatch[1] : null),
    allowPartners: partnersMatch ? partnersMatch[1].toLowerCase() === "true" : false,
    courtNames: parseCourtNames(courtNamesMatch ? courtNamesMatch[1] : null),
    eventDetails: parseEventDetails(eventDetailsMatch ? eventDetailsMatch[1] : null),
    cleanDescription: cleanSessionDescription(desc),
  };
}
