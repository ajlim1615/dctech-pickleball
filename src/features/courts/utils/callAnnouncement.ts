/**
 * What the device says out loud when an admin calls a court's players: the full
 * call, then a short repeat for anyone who missed the start in a noisy place.
 */
export function buildCallAnnouncement(courtName: string, teamA: string[], teamB: string[]): string[] {
  const matchup = [teamA, teamB]
    .filter((team) => team.length > 0)
    .map((team) => team.join(" and "))
    .join(", versus ");
  const players = [...teamA, ...teamB];
  const everyone =
    players.length > 1 ? `${players.slice(0, -1).join(", ")} and ${players[players.length - 1]}` : players.join("");
  return [
    `${courtName}. ${matchup ? `${matchup}. ` : ""}Please proceed to ${courtName}.`,
    `Again, ${courtName}${everyone ? `: ${everyone}` : ""}.`,
  ];
}

/**
 * Speaks `parts` one after another with the browser's built-in voice. Returns false when this device
 * can't speak. Call it straight from a click handler: iOS blocks speech otherwise.
 */
export function speakAnnouncement(parts: string[]): boolean {
  try {
    const synth = (globalThis as { speechSynthesis?: SpeechSynthesis }).speechSynthesis;
    const Utterance = (globalThis as { SpeechSynthesisUtterance?: typeof SpeechSynthesisUtterance })
      .SpeechSynthesisUtterance;
    if (!synth || !Utterance) return false;
    synth.cancel();
    // All are queued within the tap; one cancel() stops them all.
    for (const text of parts) {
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
