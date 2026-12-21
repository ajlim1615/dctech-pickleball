import { sanitizeString } from "@/lib/security/validation";

export const COURT_NAME_MAX = 50;

/** The session form's input name for one court ("courtName_1", "courtName_2", ...). */
export function courtNameField(slot: number): string {
  return `courtName_${slot}`;
}

/**
 * Court names typed in the session form, keyed by slot. A blank one becomes
 * "Court N", so the session always lists its courts in order.
 * Null when the form had no court name inputs at all (keep what's saved).
 */
export function readCourtNames(formData: FormData, courtCount: number): Record<string, string> | null {
  const names: Record<string, string> = {};
  let sent = false;
  for (let slot = 1; slot <= courtCount; slot++) {
    const raw = formData.get(courtNameField(slot));
    if (raw !== null) sent = true;
    names[String(slot)] = [...sanitizeString(raw)].slice(0, COURT_NAME_MAX).join("").trim() || `Court ${slot}`;
  }
  return sent ? names : null;
}

/** Two courts can't share a name: call-ups and results couldn't tell them apart. */
export function duplicateCourtNameError(names: Record<string, string>): string | null {
  const seen = new Set<string>();
  for (const name of Object.values(names)) {
    const key = name.toLowerCase();
    if (seen.has(key)) return `Two courts are both called "${name}". Give each court its own name.`;
    seen.add(key);
  }
  return null;
}

/** Names for courts added after slot `from` up to `to`: "Court N" for its slot, or the lowest free number. */
export function newCourtNames(taken: string[], from: number, to: number): string[] {
  const used = new Set(taken.map((n) => n.toLowerCase()));
  const names: string[] = [];
  for (let slot = from + 1; slot <= to; slot++) {
    let n = slot;
    if (used.has(`court ${n}`)) for (n = 1; used.has(`court ${n}`); n++);
    used.add(`court ${n}`);
    names.push(`Court ${n}`);
  }
  return names;
}

/** Every slot named: the saved names, and a free "Court N" for the slots without one. */
export function completeCourtNames(saved: Record<string, string>, slots: number[]): Record<string, string> {
  const names = { ...saved };
  for (const slot of slots) {
    names[String(slot)] ??= newCourtNames(Object.values(names), slot - 1, slot)[0];
  }
  return names;
}
