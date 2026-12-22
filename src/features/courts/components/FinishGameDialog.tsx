"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { resolveFinish, TYPED_SCORE_MAX, type ScoringRule, type ScoringTeam } from "@/features/matches/utils/scoring";
import { parseTypedScore } from "@/features/courts/utils/parseTypedScore";

interface FinishGameDialogProps {
  rule: ScoringRule;
  /** The court's running score, used as the starting point for typing. */
  initialA: number;
  initialB: number;
  teamALabel?: string;
  teamBLabel?: string;
  busy?: boolean;
  /** Points sessions: the final scores (the server decides the winner from them). Win/loss sessions: the winning team. */
  onConfirm: (scoreA: number, scoreB: number, winner: ScoringTeam | null) => void;
  onClose: () => void;
}

/**
 * Admin "Finish game": enter each team's final score (or pick the winner in a win/loss
 * session) and save, at any point in the game. The same resolveFinish the server runs
 * decides the winner shown here, so the dialog and the save can't disagree.
 */
export function FinishGameDialog({
  rule,
  initialA,
  initialB,
  teamALabel = "Team 1",
  teamBLabel = "Team 2",
  busy = false,
  onConfirm,
  onClose,
}: FinishGameDialogProps) {
  const isWinLoss = rule.trackScores === false;
  const [draftA, setDraftA] = useState(String(initialA));
  const [draftB, setDraftB] = useState(String(initialB));
  const [winner, setWinner] = useState<ScoringTeam | null>(null);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && !busy) onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  const a = parseTypedScore(draftA);
  const b = parseTypedScore(draftB);

  let error: string | null = null;
  let previewWinner: ScoringTeam | null = null;
  let canConfirm = false;

  if (isWinLoss) {
    if (!winner) error = "Pick the team that won.";
    else {
      previewWinner = winner;
      canConfirm = true;
    }
  } else if (a === null || b === null) {
    error = `Scores must be whole numbers from 0 to ${TYPED_SCORE_MAX}.`;
  } else {
    const result = resolveFinish(a, b, rule, { finishEarly: true });
    if (result.ok) {
      previewWinner = result.winner;
      canConfirm = true;
    } else {
      error = result.error;
    }
  }

  const winnerName = previewWinner === "A" ? teamALabel : previewWinner === "B" ? teamBLabel : null;

  function confirm() {
    if (!canConfirm || busy) return;
    if (isWinLoss) onConfirm(0, 0, winner);
    else onConfirm(a as number, b as number, null);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:items-center">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="finish-game-title"
        className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl dark:bg-slate-900"
      >
        <h2 id="finish-game-title" className="text-lg font-bold text-slate-900 dark:text-slate-100">
          Finish game
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          {isWinLoss ? "Pick the team that won." : "Enter each team's final score. The higher score wins."}
        </p>

        {isWinLoss ? (
          <div className="mt-4 grid grid-cols-2 gap-2">
            {(["A", "B"] as const).map((team) => (
              <Button
                key={team}
                type="button"
                variant={winner === team ? "volt" : "outline"}
                aria-pressed={winner === team}
                onClick={() => setWinner(team)}
                disabled={busy}
                className="h-12 cursor-pointer"
              >
                {team === "A" ? teamALabel : teamBLabel} won
              </Button>
            ))}
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-2 gap-3">
            <ScoreField label={teamALabel} value={draftA} onChange={setDraftA} disabled={busy} />
            <ScoreField label={teamBLabel} value={draftB} onChange={setDraftB} disabled={busy} />
          </div>
        )}

        <p className="mt-3 min-h-5 text-sm font-medium" aria-live="polite">
          {error ? (
            <span className="text-rose-700 dark:text-rose-400">{error}</span>
          ) : (
            <span className="text-emerald-700 dark:text-emerald-400">{winnerName} wins</span>
          )}
        </p>

        <div className="mt-4 flex gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={busy} className="h-11 flex-1 cursor-pointer">
            Cancel
          </Button>
          <Button type="button" variant="volt" onClick={confirm} disabled={!canConfirm || busy} className="h-11 flex-1 cursor-pointer">
            {busy ? "Saving…" : "Finish game"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function ScoreField({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  disabled: boolean;
}) {
  return (
    <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600 dark:text-slate-400">
      {label}
      <input
        inputMode="numeric"
        value={value}
        disabled={disabled}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => onChange(e.target.value)}
        className="h-14 rounded-xl border border-slate-300 bg-white text-center font-mono text-3xl font-bold text-slate-900 tabular-nums focus-visible:outline-2 focus-visible:outline-emerald-500 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100"
      />
    </label>
  );
}
