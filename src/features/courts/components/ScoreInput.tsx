"use client";

import { useRef, useState } from "react";
import { parseTypedScore } from "@/features/courts/utils/parseTypedScore";

interface ScoreInputProps {
  value: number;
  /** Used in the accessible name, e.g. "Team 1". */
  label: string;
  onCommit: (score: number) => void;
  disabled?: boolean;
  className?: string;
}

/**
 * A score number that can be typed. Tap it, type a whole number (0–15), then press Enter
 * or leave the box. Escape or an invalid value keeps the previous score. Typing only sets
 * the score on screen, the same as + and −; nothing is saved until Submit or Finish game.
 */
export function ScoreInput({ value, label, onCommit, disabled, className = "" }: ScoreInputProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  // Guards against a second finish call: Enter unmounts the box, and the browser can
  // fire blur on the way out.
  const open = useRef(false);

  function finish(commit: boolean) {
    if (!open.current) return;
    open.current = false;
    setEditing(false);
    if (!commit) return;
    const next = parseTypedScore(draft);
    if (next !== null && next !== value) onCommit(next);
  }

  if (!editing) {
    return (
      <button
        type="button"
        disabled={disabled}
        aria-label={`Type ${label} score`}
        onClick={() => {
          setDraft(String(value));
          open.current = true;
          setEditing(true);
        }}
        className={`cursor-text rounded-md disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-emerald-500 ${className}`}
      >
        {value}
      </button>
    );
  }

  return (
    <input
      autoFocus
      inputMode="numeric"
      aria-label={`${label} score`}
      value={draft}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => finish(true)}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          finish(true);
        } else if (e.key === "Escape") {
          finish(false);
        }
      }}
      className={`w-20 rounded-md border border-slate-300 bg-white px-1 font-mono tabular-nums text-4xl font-bold text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 ${className}`}
    />
  );
}
