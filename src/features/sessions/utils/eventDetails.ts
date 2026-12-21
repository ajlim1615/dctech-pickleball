import { sanitizeString } from "@/lib/security/validation";
import {
  encodeEventDetailsTag,
  normalizeEventDetails,
  parseInclusionsInput,
  type SessionEventDetails,
} from "@/lib/utils";

/** Common quick-select inclusions for pickleball open-play sessions. */
export const INCLUSION_PRESETS = [
  "Court fee",
  "Pickleballs",
  "Drinking water",
  "Paddles available",
  "Snacks / Refreshments",
  "Parking",
] as const;

/** Common color keywords mapped to a CSS swatch color for Theme / Dress code badges. */
const THEME_COLOR_SWATCHES: Array<[RegExp, string]> = [
  [/\b(?:navy|dark\s*blue)\b/i, "#1e3a8a"],
  [/\b(?:sky|light\s*blue|baby\s*blue|aqua)\b/i, "#38bdf8"],
  [/\b(?:blue|royal\s*blue|cobalt)\b/i, "#3b82f6"],
  [/\b(?:pink|blush|magenta|fuchsia)\b/i, "#ec4899"],
  [/\b(?:rose|coral)\b/i, "#f43f5e"],
  [/\b(?:maroon|burgundy|crimson)\b/i, "#9f1239"],
  [/\b(?:red|scarlet)\b/i, "#ef4444"],
  [/\b(?:emerald|mint|sage|green|olive|forest)\b/i, "#10b981"],
  [/\b(?:lime|neon|volt|chartreuse)\b/i, "#a3e635"],
  [/\b(?:teal|cyan|turquoise)\b/i, "#14b8a6"],
  [/\b(?:yellow|gold|mustard)\b/i, "#eab308"],
  [/\b(?:orange|peach|tangerine)\b/i, "#f97316"],
  [/\b(?:purple|violet|lavender|lilac)\b/i, "#a855f7"],
  [/\b(?:brown|mocha|khaki|tan)\b/i, "#92400e"],
  [/\b(?:beige|cream|ivory)\b/i, "#e7dcc8"],
  [/\b(?:gray|grey|silver|charcoal|ash)\b/i, "#94a3b8"],
  [/\b(?:black|dark)\b/i, "#1e293b"],
  [/\b(?:white)\b/i, "#ffffff"],
];

/** Returns up to 2 hex color swatches detected in a theme string (e.g. "Gray or Pink" -> 2 dots, "Dark Blue" -> 1 dot). */
export function detectThemeSwatches(text?: string | null): string[] {
  if (!text) return [];
  // Mask matched spans in priority order so compound shades like "Dark Blue" or "Light Blue"
  // never double-match "Blue" or "Dark".
  let remaining = text;
  const matches: Array<{ index: number; color: string }> = [];
  for (const [regex, color] of THEME_COLOR_SWATCHES) {
    const m = regex.exec(remaining);
    if (m) {
      matches.push({ index: m.index, color });
      remaining =
        remaining.slice(0, m.index) +
        " ".repeat(m[0].length) +
        remaining.slice(m.index + m[0].length);
    }
  }
  matches.sort((a, b) => a.index - b.index);
  const out: string[] = [];
  for (const m of matches) {
    if (!out.includes(m.color)) out.push(m.color);
    if (out.length >= 2) break;
  }
  return out;
}

/** Reads and sanitizes optional session event details from a FormData submission. */
export function extractEventDetailsFromFormData(formData: FormData): SessionEventDetails {
  const themeMode = sanitizeString(formData.get("themeMode"));
  const rawTheme = sanitizeString(formData.get("theme")).slice(0, 120);
  const rawThemeMen = sanitizeString(formData.get("themeMen")).slice(0, 80);
  const rawThemeWomen = sanitizeString(formData.get("themeWomen")).slice(0, 80);

  const theme = themeMode === "split" ? "" : rawTheme;
  const themeMen = themeMode === "everyone" ? "" : rawThemeMen;
  const themeWomen = themeMode === "everyone" ? "" : rawThemeWomen;

  const fee = sanitizeString(formData.get("fee")).slice(0, 120);
  const paymentName = sanitizeString(formData.get("paymentName")).slice(0, 120);
  const paymentInfo = sanitizeString(formData.get("paymentInfo")).slice(0, 200);
  const paymentQrUrl = sanitizeString(formData.get("paymentQrUrl")).slice(0, 500);
  const whatToBring = sanitizeString(formData.get("whatToBring")).slice(0, 200);
  const sponsor = sanitizeString(formData.get("sponsor")).slice(0, 120);
  const rawInclusions = sanitizeString(formData.get("inclusions")).slice(0, 400);
  const inclusions = parseInclusionsInput(rawInclusions).slice(0, 12);

  return normalizeEventDetails({
    theme,
    themeMen,
    themeWomen,
    fee,
    paymentName,
    paymentInfo,
    paymentQrUrl,
    inclusions,
    whatToBring,
    sponsor,
  });
}

export function buildEventDetailsTagFromFormData(formData: FormData): string {
  return encodeEventDetailsTag(extractEventDetailsFromFormData(formData));
}

const FREE_FEE_REGEX = /^(?:free|none|n\/a|₱?\s*0(?:\.0+)?|php\s*0(?:\.0+)?)$/i;

/** Returns true when a session has a non-free fee or payment details configured. */
export function isPaidSession(details?: SessionEventDetails | null): boolean {
  if (!details) return false;
  const fee = (details.fee ?? "").trim();
  if (fee && !FREE_FEE_REGEX.test(fee)) return true;
  return Boolean(details.paymentInfo || details.paymentName || details.paymentQrUrl);
}
