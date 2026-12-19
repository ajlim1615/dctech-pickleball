"use client";

import { useRef, useState, useTransition } from "react";
import { useFlashMessage } from "@/hooks/useFlashMessage";
import {
  autoFillSlot,
  autoPickReplacement,
  callCourtPlayers,
  cancelMatch,
  fillSlot,
  markNoShow,
  removeFromCourt,
  replacePlayer,
  switchTeams,
  undoCourtChange,
  type CourtChangeResult,
} from "@/features/courts/api/courtPlayerActions";
import { sendUpNextToCourt, startChosenPlayers } from "@/features/queue/api/upNextActions";
import { cancelAnnouncement } from "@/features/courts/utils/callAnnouncement";

type Team = "team_a" | "team_b";

/** The change the Undo toast can put back. */
export type LastCourtChange = { matchId: string; changeId: string; message: string; at: number };

/**
 * Every live-court and free-court action, shared by the session page and the court
 * monitor. Tracks the pending state, the last error, and the last undoable change.
 */
export function useCourtActions(sessionId?: string) {
  const [pending, startTransition] = useTransition();
  const { message, flash, clear } = useFlashMessage();
  const [lastChange, setLastChange] = useState<LastCourtChange | null>(null);

  // One court change at a time. `pending` only disables buttons after the next render,
  // so a fast second tap could still get in; this lock stops it straight away.
  const busy = useRef(false);

  function run(
    matchId: string,
    text: string | ((res: Extract<CourtChangeResult, { success: true }>) => string),
    action: () => Promise<CourtChangeResult>
  ) {
    if (busy.current) return;
    busy.current = true;
    clear();
    startTransition(async () => {
      try {
        const res = await action();
        if ("error" in res) {
          flash("error", res.error);
          return;
        }
        const label = typeof text === "function" ? text(res) : text;
        flash("success", res.unpaired.length > 0 ? `${label} They are no longer paired.` : label);
        setLastChange(res.changeId ? { matchId, changeId: res.changeId, message: label, at: Date.now() } : null);
      } finally {
        busy.current = false;
      }
    });
  }

  // `onFail` runs when the action errors or is dropped because another one is running.
  function start(action: () => Promise<{ success: true } | { error: string }>, text: string, onFail?: () => void) {
    if (busy.current) {
      onFail?.();
      return;
    }
    busy.current = true;
    clear();
    startTransition(async () => {
      let res: { success: true } | { error: string };
      try {
        res = await action();
      } catch (e) {
        onFail?.();
        throw e;
      } finally {
        busy.current = false;
      }
      if ("error" in res) {
        onFail?.();
        flash("error", res.error);
      } else flash("success", text);
    });
  }

  return {
    pending,
    message,
    lastChange,
    clearMessages: clear,
    dismissUndo: () => setLastChange(null),
    // `fromBreak`: the admin confirmed an on-break player (their break ends).
    replace: (matchId: string, outId: string, inId: string, name: string, fromBreak = false) =>
      run(matchId, `${name} is in.`, () => replacePlayer(matchId, outId, inId, fromBreak ? { fromBreak } : undefined)),
    autoPick: (matchId: string, outId: string, outName?: string) =>
      run(
        matchId,
        (res) =>
          res.replacementName
            ? outName
              ? `Replaced ${outName} with ${res.replacementName}.`
              : `${res.replacementName} is in.`
            : outName
              ? `Replaced ${outName}.`
              : "Replaced.",
        () => autoPickReplacement(matchId, outId)
      ),
    switchTeams: (matchId: string, p1: string, p2: string) => run(matchId, "Teams switched.", () => switchTeams(matchId, p1, p2)),
    remove: (matchId: string, playerId: string, name: string) =>
      run(matchId, `${name} is back at the front of the line.`, () => removeFromCourt(matchId, playerId)),
    fill: (matchId: string, team: Team, playerId: string, name: string, fromBreak = false) =>
      run(matchId, `${name} is in.`, () => fillSlot(matchId, team, playerId, fromBreak ? { fromBreak } : undefined)),
    autoFill: (matchId: string, team: Team) =>
      run(
        matchId,
        (res) => (res.replacementName ? `${res.replacementName} is in.` : "Slot filled."),
        () => autoFillSlot(matchId, team)
      ),
    noShow: (matchId: string, playerId: string, name: string) =>
      run(matchId, `${name} is on a break; the next in line is in.`, () => markNoShow(matchId, playerId)),
    undo: (change: LastCourtChange) => {
      setLastChange(null);
      run(change.matchId, "Undone.", () => undoCourtChange(change.matchId, change.changeId));
    },
    cancelMatch: (matchId: string) => {
      setLastChange(null);
      run(matchId, "Game cancelled. Players returned to the front of the line.", () => cancelMatch(matchId));
    },
    // `spoke`: whether this device started the voice announcement. If the call fails,
    // the announcement is stopped so nobody walks to a court they weren't called to.
    callPlayers: (matchId: string, spoke: boolean, courtName: string) =>
      start(
        () => callCourtPlayers(matchId),
        spoke ? `Calling players to ${courtName}.` : "Players' phones alerted. This device can't play voice announcements.",
        cancelAnnouncement
      ),
    sendCard: (cardId: string, courtId: string) => {
      if (!sessionId) return;
      start(() => sendUpNextToCourt(sessionId, cardId, courtId), "Game started.");
    },
    startChosen: (courtId: string, teamA: string[], teamB: string[], fromBreak = false) => {
      if (!sessionId) return;
      start(() => startChosenPlayers(sessionId, courtId, teamA, teamB, fromBreak ? { fromBreak } : undefined), "Game started.");
    },
  };
}

export type CourtActions = ReturnType<typeof useCourtActions>;
