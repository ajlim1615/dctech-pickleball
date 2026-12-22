"use client";

import { Crown } from "@/components/ui/icons";
import type { MonthlyChampionEntry } from "../utils/champions";
import { formatMonthLabel } from "../utils/months";

interface MonthlyChampionsStripProps {
  champions: MonthlyChampionEntry[];
  activeMonth?: string | null;
  onSelectMonth: (monthKey: string) => void;
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "P";
}

/** Compact horizontal Hall of Fame strip listing each completed past month's #1 champion(s). */
export function MonthlyChampionsStrip({
  champions,
  activeMonth,
  onSelectMonth,
}: MonthlyChampionsStripProps) {
  if (champions.length === 0) return null;

  return (
    <section aria-labelledby="champions-heading" className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <h2
          id="champions-heading"
          className="inline-flex items-center gap-1.5 text-sm font-extrabold text-slate-900 dark:text-slate-100"
        >
          <Crown className="h-4 w-4 text-[#c8961e] dark:text-[#f5c84c]" aria-hidden />
          Past monthly champions
        </h2>
        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
          {champions.length} {champions.length === 1 ? "month" : "months"}
        </span>
      </div>

      <div className="flex gap-2.5 overflow-x-auto pb-1">
        {champions.map((entry) => {
          const isSelected = activeMonth === entry.month;
          const primary = entry.winners[0];
          const names = entry.winners
            .map((w) => w.full_name || w.display_name || "Player")
            .join(" & ");

          return (
            <button
              key={entry.month}
              type="button"
              onClick={() => onSelectMonth(entry.month)}
              className={`group flex shrink-0 items-center gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition-all cursor-pointer ${
                isSelected
                  ? "border-[#c8961e] dark:border-[#f5c84c]/70 bg-amber-50/70 dark:bg-[#f5c84c]/10 shadow-xs"
                  : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 hover:border-slate-300 dark:hover:border-slate-700"
              }`}
            >
              {primary?.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={primary.avatar_url}
                  alt=""
                  width={36}
                  height={36}
                  loading="lazy"
                  decoding="async"
                  className="h-9 w-9 rounded-full object-cover ring-2 ring-[#f5c84c]/70 shrink-0"
                />
              ) : (
                <div className="h-9 w-9 rounded-full bg-slate-100 dark:bg-slate-800 ring-2 ring-[#f5c84c]/70 flex items-center justify-center font-mono text-[11px] font-bold text-slate-700 dark:text-slate-200 shrink-0">
                  {initials(names)}
                </div>
              )}

              <div className="min-w-0">
                <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#a37610] dark:text-[#f5c84c]">
                  {formatMonthLabel(entry.month)}
                </div>
                <div className="max-w-[160px] truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                  {names}
                </div>
                {primary && (
                  <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {primary.games_won}W · {primary.win_rate}%
                    {entry.winners.length > 1 ? " (tied)" : ""}
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
