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

/** Reads and sanitizes optional session event details from a FormData submission. */
export function extractEventDetailsFromFormData(formData: FormData): SessionEventDetails {
  const theme = sanitizeString(formData.get("theme")).slice(0, 120);
  const fee = sanitizeString(formData.get("fee")).slice(0, 120);
  const paymentName = sanitizeString(formData.get("paymentName")).slice(0, 120);
  const paymentInfo = sanitizeString(formData.get("paymentInfo")).slice(0, 200);
  const whatToBring = sanitizeString(formData.get("whatToBring")).slice(0, 200);
  const sponsor = sanitizeString(formData.get("sponsor")).slice(0, 120);
  const rawInclusions = sanitizeString(formData.get("inclusions")).slice(0, 400);
  const inclusions = parseInclusionsInput(rawInclusions).slice(0, 12);

  return normalizeEventDetails({
    theme,
    fee,
    paymentName,
    paymentInfo,
    inclusions,
    whatToBring,
    sponsor,
  });
}

export function buildEventDetailsTagFromFormData(formData: FormData): string {
  return encodeEventDetailsTag(extractEventDetailsFromFormData(formData));
}
