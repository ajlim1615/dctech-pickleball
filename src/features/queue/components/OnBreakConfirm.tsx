"use client";

import { Button } from "@/components/ui/button";

/**
 * Inline "put an on-break player in anyway?" check, shown at the top of a picker sheet.
 * Same inline alert style as the court card's "Remove court?" confirm.
 */
export function OnBreakConfirm({ name, onConfirm, onCancel }: { name: string; onConfirm: () => void; onCancel: () => void }) {
  const question = `${name} is on a break. Put them in anyway?`;
  return (
    <div
      role="alertdialog"
      aria-label={question}
      className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 px-3 py-2"
    >
      <span className="min-w-0 text-sm font-medium text-amber-900 dark:text-amber-200">{question}</span>
      <div className="flex items-center gap-2">
        <Button type="button" size="sm" variant="outline" onClick={onCancel} className="h-9 cursor-pointer">
          Cancel
        </Button>
        <Button type="button" size="sm" onClick={onConfirm} autoFocus className="h-9 cursor-pointer">
          Put in
        </Button>
      </div>
    </div>
  );
}

/** The small "On a break" group heading used in the picker sheets. */
export function OnBreakHeading() {
  return (
    <li className="pt-2 text-xs font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300">
      On a break
    </li>
  );
}
