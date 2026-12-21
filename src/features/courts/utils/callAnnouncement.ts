/** What the device says out loud when an admin calls a court's players. */
export function buildCallAnnouncement(courtName: string, teamA: string[], teamB: string[]): string {
  const matchup = [teamA, teamB]
    .filter((team) => team.length > 0)
    .map((team) => team.join(" and "))
    .join(", versus ");
  return `${courtName}. ${matchup ? `${matchup}. ` : ""}Please proceed to ${courtName}.`;
}

/** Said twice, so players who missed the start in a noisy place still hear it. */
const TIMES_SPOKEN = 2;

/**
 * Speaks `text` twice with the browser's built-in voice. Returns false when this device
 * can't speak. Call it straight from a click handler: iOS blocks speech otherwise.
 */
export function speakAnnouncement(text: string): boolean {
  try {
    const synth = (globalThis as { speechSynthesis?: SpeechSynthesis }).speechSynthesis;
    const Utterance = (globalThis as { SpeechSynthesisUtterance?: typeof SpeechSynthesisUtterance })
      .SpeechSynthesisUtterance;
    if (!synth || !Utterance) return false;
    synth.cancel();
    // Both are queued within the tap; one cancel() stops them both.
    for (let i = 0; i < TIMES_SPOKEN; i++) {
      const utterance = new Utterance(text);
      utterance.lang = "en-US";
      utterance.rate = 0.9;
      synth.speak(utterance);
    }
    return true;
  } catch {
    return false;
  }
}

/** Stops an announcement in progress, e.g. when the call it announced failed. */
export function cancelAnnouncement(): void {
  try {
    (globalThis as { speechSynthesis?: SpeechSynthesis }).speechSynthesis?.cancel();
  } catch {}
}
