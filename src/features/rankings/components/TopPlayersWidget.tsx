"use client";

import { useState } from "react";
import Link from "next/link";
import { Flame, Trophy } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatRating } from "@/lib/utils";
import { RATING_RULES } from "../ratingConfig";
import type { LeaderboardMode, RankedPlayer } from "../api/rankingActions";
import { HOT_STREAK_MIN } from "../utils/form";
import { formatPointDiff } from "../utils/leaderboardModes";

interface TopPlayersWidgetProps {
  allTimeTop: RankedPlayer[];
  monthlyTop: RankedPlayer[];
  totalAllTime: number;
  totalMonthly: number;
  monthKey: string;
  monthLabel: string;
  currentUserId?: string | null;
}

export function TopPlayersWidget({
  allTimeTop,
  monthlyTop,
  totalAllTime,
  totalMonthly,
  monthKey,
  monthLabel,
  currentUserId,
}: TopPlayersWidgetProps) {
  const [mode, setMode] = useState<LeaderboardMode>("monthly");
  const isMonthly = mode === "monthly";
  const players = isMonthly ? monthlyTop : allTimeTop;
  const rankingsHref = isMonthly
    ? `/rankings?view=monthly&month=${encodeURIComponent(monthKey)}`
    : "/rankings?view=all_time";

  return (
    <div className="lg:absolute lg:inset-0 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/80 p-6 space-y-4 shadow-sm backdrop-blur-md flex flex-col">
      <div className="space-y-3 border-b border-slate-100 dark:border-slate-800 pb-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-500/30 flex items-center justify-center text-amber-600 dark:text-amber-400">
              <Trophy className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                Top Players
              </h3>
              <p className="text-xs text-slate-500 font-mono">
                {isMonthly ? `${monthLabel} · Most wins` : "Highest ratings right now"}
              </p>
            </div>
          </div>

          <Link
            href={rankingsHref}
            className="text-xs font-mono font-bold text-amber-600 dark:text-amber-400 hover:underline shrink-0"
          >
            All →
          </Link>
        </div>

        {/* Compact Monthly / All-Time toggle */}
        <div
          role="tablist"
          aria-label="Top players period"
          className="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-950/70 p-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={isMonthly}
            onClick={() => setMode("monthly")}
            className={`rounded-lg px-3 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
              isMonthly
                ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
            }`}
          >
            {monthLabel}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={!isMonthly}
            onClick={() => setMode("all_time")}
            className={`rounded-lg px-3 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
              !isMonthly
                ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
            }`}
          >
            All-Time
          </button>
        </div>
      </div>

      {/* Scrollable Top 10 Player List */}
      <div className="space-y-2 flex-1 min-h-0 max-h-[420px] lg:max-h-none overflow-y-auto pr-1">
        {players.length === 0 && (
          <p className="text-xs text-slate-600 dark:text-slate-400 font-mono py-8 text-center">
            {isMonthly
              ? `No one is ranked in ${monthLabel} yet. Players need ${RATING_RULES.monthlyQualifyGames} ranked games.`
              : `No one is ranked yet. Players need ${RATING_RULES.qualifyGames} ranked games.`}
          </p>
        )}
        {players.map((player) => {
          const name = player.full_name || player.display_name || "Player";
          const initials = name
            .split(/\s+/)
            .slice(0, 2)
            .map((part) => part[0]?.toUpperCase() ?? "")
            .join("");
          const isMe = Boolean(currentUserId && player.id === currentUserId);
          const isFirst = player.rank === 1;
          const isSecond = player.rank === 2;
          const isThird = player.rank === 3;

          const cardTone = isFirst
            ? "border-amber-400/45 dark:border-amber-500/35 bg-gradient-to-r from-amber-50/90 via-white to-white dark:from-amber-950/30 dark:via-slate-950/75 dark:to-slate-950/60"
            : isSecond
              ? "border-slate-300/80 dark:border-slate-700/80 bg-slate-50/90 dark:bg-slate-950/70"
              : isThird
                ? "border-orange-300/50 dark:border-orange-900/50 bg-orange-50/40 dark:bg-slate-950/60"
                : "border-slate-200/80 dark:border-slate-800/80 bg-white/70 dark:bg-slate-950/40";
          const rankPillTone = isFirst
            ? "bg-amber-400 text-slate-950 ring-2 ring-white dark:ring-slate-900"
            : isSecond
              ? "bg-slate-300 text-slate-900 dark:bg-slate-600 dark:text-white ring-2 ring-white dark:ring-slate-900"
              : isThird
                ? "bg-amber-700 text-amber-50 ring-2 ring-white dark:ring-slate-900"
                : "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300 ring-2 ring-white dark:ring-slate-900";
          const avatarRingTone = isFirst
            ? "ring-2 ring-amber-400/80"
            : isSecond
              ? "ring-2 ring-slate-300 dark:ring-slate-600"
              : isThird
                ? "ring-2 ring-amber-700/60"
                : "ring-1 ring-slate-200 dark:ring-slate-700";

          return (
            <Link
              key={player.id}
              href={rankingsHref}
              title={
                player.tied
                  ? `Tied for #${player.rank} — View full rankings`
                  : `Rank #${player.rank} — View full rankings`
              }
              className={`group flex items-center justify-between gap-3 px-3 py-2.5 rounded-2xl border shadow-2xs transition-all hover:-translate-y-0.5 hover:shadow-sm ${cardTone}`}
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                {/* Avatar + Rank Badge */}
                <div className="relative shrink-0">
                  <div
                    className={`h-9 w-9 rounded-full overflow-hidden bg-slate-100 dark:bg-slate-800 flex items-center justify-center font-mono font-extrabold text-xs text-slate-700 dark:text-slate-200 ${avatarRingTone}`}
                  >
                    {player.avatar_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={player.avatar_url}
                        alt=""
                        width={36}
                        height={36}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      initials || "P"
                    )}
                  </div>
                  <span
                    className={`absolute -bottom-1 -right-1 h-4.5 min-w-4.5 px-1 rounded-full flex items-center justify-center font-mono font-black text-[9px] shadow-xs ${rankPillTone}`}
                  >
                    {player.tied ? "T" : "#"}
                    {player.rank}
                  </span>
                </div>

                {/* Name + Record + Win-Rate Micro-Bar */}
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 truncate group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
                      {name}
                    </span>
                    {isMe && (
                      <span className="shrink-0 rounded-full bg-emerald-600/15 dark:bg-[#d4e938]/15 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-emerald-700 dark:text-[#d4e938]">
                        You
                      </span>
                    )}
                    {player.win_streak >= HOT_STREAK_MIN && (
                      <span
                        title={`${player.win_streak}-game win streak`}
                        className="shrink-0 inline-flex items-center gap-0.5 rounded-full bg-orange-500/15 px-1.5 py-0.5 font-mono text-[9px] font-bold text-orange-600 dark:text-orange-400"
                      >
                        <Flame className="h-2.5 w-2.5" aria-hidden />
                        {player.win_streak}W
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-slate-600 dark:text-slate-400 font-mono tabular-nums whitespace-nowrap">
                      {isMonthly
                        ? `${player.games_won}W-${player.games_lost}L · ${player.win_rate}% · ${formatPointDiff(player.point_diff)}`
                        : `${player.games_won}W-${player.games_lost}L · ${player.win_rate}%`}
                    </span>
                    <div className="hidden sm:block h-1.5 flex-1 max-w-14 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${isFirst ? "bg-amber-400" : "bg-emerald-500"}`}
                        style={{ width: `${Math.max(8, Math.min(100, player.win_rate))}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              <Badge
                variant={isFirst ? "volt" : "secondary"}
                className="font-mono text-xs font-extrabold tabular-nums px-2.5 py-1 shrink-0"
              >
                {isMonthly ? `${player.games_won}W` : `★ ${formatRating(player.skill_rating)}`}
              </Badge>
            </Link>
          );
        })}
      </div>

      <Link href={rankingsHref} className="w-full pt-1">
        <Button variant="outline" size="sm" className="w-full font-mono text-xs font-bold h-9">
          {isMonthly
            ? `View ${monthLabel} Rankings (${totalMonthly} Active) →`
            : `View Full Ranking Ladder (${totalAllTime} Players) →`}
        </Button>
      </Link>
    </div>
  );
}
