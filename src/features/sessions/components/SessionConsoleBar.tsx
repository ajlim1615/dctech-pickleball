"use client";

import { useTransition } from "react";
import { PlayCircle, Square, Users, LayoutGrid, X, Maximize2, Minimize2 } from "@/components/ui/icons";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { useFlashMessage } from "@/hooks/useFlashMessage";
import { fillOpenCourts } from "@/features/queue/api/queueActions";
import { QueueModeBadge } from "./RankedBadge";
import { formatPHTTime } from "@/lib/timezone";
import type { ActiveCourtView, Session } from "@/types";

interface SessionConsoleBarProps {
  session: Session;
  sessionTitle?: string;
  status: Session["status"];
  courts: ActiveCourtView[];
  waitingCount: number;
  checkedInCount: number;
  /** Players who checked out of this session. */
  checkedOutCount?: number;
  onStart: () => void;
  isStarting: boolean;
  onAddPlayers: () => void;
  onEnd: () => void;
  /** Distraction-free admin queueing mode. */
  focusMode?: boolean;
  onToggleFocusMode?: () => void;
  /** Opens the checked-in players modal directly from the console bar. */
  onViewCheckedIn?: () => void;
}

/**
 * Sticky admin control strip for running a session: one place for start,
 * adding players, filling courts and ending.
 */
export function SessionConsoleBar({
  session,
  sessionTitle,
  status,
  courts,
  waitingCount,
  checkedInCount,
  checkedOutCount = 0,
  onStart,
  isStarting,
  onAddPlayers,
  onEnd,
  focusMode = false,
  onToggleFocusMode,
  onViewCheckedIn,
}: SessionConsoleBarProps) {
  const [isFilling, startFilling] = useTransition();
  const { message: notice, flash, clear } = useFlashMessage();

  const inPlay = courts.filter((c) => c.status === "occupied").length;
  const open = courts.filter((c) => c.status === "available" && !c.current_match_id).length;
  const isLive = status === "active";

  function handleFill() {
    clear();
    startFilling(async () => {
      const res = await fillOpenCourts(session.id);
      if (res?.error) {
        flash("error", res.error);
      } else {
        flash(
          "success",
          `Started ${res.filled} court${res.filled === 1 ? "" : "s"}${
            res.remainingOpen ? ` · ${res.remainingOpen} still open (no Up Next game ready)` : ""
          }`
        );
      }
    });
  }

  if (status !== "active" && status !== "scheduled") return null;

  const titleLabel = sessionTitle || session.title;

  return (
    <div
      className={
        focusMode
          ? "sticky top-0 z-30 -mx-3.5 sm:-mx-6 lg:-mx-8 px-3.5 sm:px-6 lg:px-8 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#090d14]/95 backdrop-blur-md shadow-xs"
          : "sticky top-16 z-30 -mx-4 px-4 py-2 sm:py-3 border-y border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#090d14]/95 backdrop-blur-md"
      }
    >
      <div className="flex flex-col lg:flex-row lg:items-center gap-2 sm:gap-3 lg:gap-4">
        {/* Status + live counts */}
        <div className="flex items-center gap-x-3 xl:gap-x-4 gap-y-1 min-w-0 flex-1 flex-wrap">
          {focusMode && (
            <>
              <span
                className="text-sm font-extrabold tracking-tight text-slate-900 dark:text-slate-100 truncate max-w-[180px] xl:max-w-[240px]"
                title={titleLabel}
              >
                {titleLabel}
              </span>
              <QueueModeBadge description={session.description} />
            </>
          )}
          {isLive ? (
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping motion-reduce:animate-none absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
              </span>
              Live until {formatPHTTime(session.end_time)}
            </span>
          ) : (
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-amber-700 dark:text-amber-400">
              <span className="h-2 w-2 rounded-full bg-amber-500" />
              Starts {formatPHTTime(session.start_time)}
            </span>
          )}
          <dl className="flex items-baseline gap-x-4 gap-y-1 flex-wrap text-sm">
            <Stat label="waiting" value={waitingCount} highlight={isLive && waitingCount >= 4 && open > 0} />
            <Stat label={`of ${courts.length} in play`} value={inPlay} />
            <Stat label="open" value={open} />
            {onViewCheckedIn && checkedInCount > 0 ? (
              <div className="hidden sm:flex items-baseline gap-1 text-slate-500 dark:text-slate-400">
                <dt className="sr-only">checked in</dt>
                <dd>
                  <button
                    type="button"
                    onClick={onViewCheckedIn}
                    title="View checked-in attendees"
                    className="inline-flex items-baseline gap-1 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors cursor-pointer underline decoration-slate-300 dark:decoration-slate-700 underline-offset-2"
                  >
                    <span className="font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                      {checkedInCount}
                    </span>
                    <span>checked in</span>
                  </button>
                </dd>
              </div>
            ) : (
              <Stat label="checked in" value={checkedInCount} className="hidden sm:flex" />
            )}
            <Stat label="checked out" value={checkedOutCount} className="hidden sm:flex" />
          </dl>
        </div>

        {/* Actions */}
        <div className="flex items-center flex-wrap lg:flex-nowrap shrink-0 gap-1.5 sm:gap-2 lg:ml-auto">
          {!isLive && (
            <Button variant="volt" size="sm" onClick={onStart} disabled={isStarting} className="font-bold h-11 px-4 cursor-pointer">
              <PlayCircle className="h-4 w-4 mr-1.5" />
              {isStarting ? "Starting…" : "Start session"}
            </Button>
          )}

          {/* Adding players to the line only works once the session is live. */}
          {isLive && (
            <Button variant="outline" size="sm" onClick={onAddPlayers} aria-label="Add players" className="font-semibold h-11 min-w-11 px-3 cursor-pointer">
              <Users className="h-4 w-4 sm:mr-1.5" />
              <span className="hidden sm:inline">Add players</span>
            </Button>
          )}

          {isLive && (
            <>
              <Button
                variant={waitingCount >= 4 && open > 0 ? "volt" : "outline"}
                size="sm"
                onClick={handleFill}
                disabled={isFilling || open === 0 || waitingCount < 4}
                className="font-bold h-11 cursor-pointer disabled:cursor-not-allowed"
                title="Start the Up Next games on every open court"
              >
                <LayoutGrid className="h-4 w-4 mr-1.5" />
                {isFilling ? "Starting…" : <><span className="sm:hidden">Fill courts</span><span className="hidden sm:inline">Fill open courts</span></>}
              </Button>

              {onToggleFocusMode && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onToggleFocusMode}
                  aria-pressed={focusMode}
                  title={
                    focusMode
                      ? "Exit focus mode and show full session page"
                      : "Focus mode: hide the menu, chat and standings while you run the queue"
                  }
                  className={`font-semibold h-11 px-3 cursor-pointer ${
                    focusMode
                      ? "border-emerald-500/60 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-950/80"
                      : ""
                  }`}
                >
                  {focusMode ? (
                    <>
                      <Minimize2 className="h-4 w-4 sm:mr-1.5" />
                      <span className="hidden sm:inline">Exit focus</span>
                    </>
                  ) : (
                    <>
                      <Maximize2 className="h-4 w-4 sm:mr-1.5" />
                      <span className="hidden sm:inline">Focus mode</span>
                    </>
                  )}
                </Button>
              )}

              {/* A session ends only once every court is free; the wrapper keeps the reason visible on hover. */}
              <span
                className={inPlay > 0 ? "cursor-not-allowed" : undefined}
                title={inPlay > 0 ? "Finish the games in play first, then end the session." : undefined}
              >
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onEnd}
                  disabled={inPlay > 0}
                  className="font-semibold h-11 px-2.5 sm:px-3 text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 cursor-pointer"
                >
                  <Square className="h-3.5 w-3.5 mr-1.5" />
                  End<span className="hidden sm:inline">&nbsp;session</span>
                </Button>
              </span>
            </>
          )}
        </div>
      </div>

      {notice && (
        <div
          role={notice.kind === "error" ? "alert" : "status"}
          className={`mt-2 flex items-center justify-between gap-2 text-sm ${
            notice.kind === "success" ? "text-emerald-700 dark:text-emerald-400" : "text-amber-700 dark:text-amber-400"
          }`}
        >
          <span>{notice.text}</span>
          {notice.kind === "error" && (
            <IconButton label="Dismiss message" onClick={clear} tone="danger">
              <X className="h-4 w-4" />
            </IconButton>
          )}
        </div>
      )}
    </div>
  );
}

function Stat({
  label,
  value,
  highlight,
  className = "flex",
}: {
  label: string;
  value: number | string;
  highlight?: boolean;
  className?: string;
}) {
  return (
    <div className={`${className} items-baseline gap-1 ${highlight ? "text-emerald-700 dark:text-emerald-400" : "text-slate-500 dark:text-slate-400"}`}>
      <dt className="sr-only">{label}</dt>
      <dd className="font-semibold tabular-nums text-slate-900 dark:text-slate-100">{value}</dd>
      <span aria-hidden>{label}</span>
    </div>
  );
}
