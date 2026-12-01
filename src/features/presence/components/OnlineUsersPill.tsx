"use client";

import { useEffect, useRef, useState } from "react";
import { PlayerAvatar } from "@/components/ui/PlayerAvatar";
import { Badge } from "@/components/ui/badge";
import { cn, formatRating } from "@/lib/utils";
import {
  useOnlineCount,
  useOnlinePresence,
} from "@/features/presence/hooks/useOnlinePresence";

function OnlineUsersPopover({
  currentUserId,
  onClose,
}: {
  currentUserId: string;
  onClose: () => void;
}) {
  const { users, activeCount, idleCount } = useOnlinePresence();

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-label="Online players"
      className="fixed right-4 top-[4.25rem] sm:absolute sm:right-0 sm:top-auto sm:mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-2xl animate-in fade-in zoom-in-95 duration-150 z-50"
    >
      <div className="flex items-center justify-between gap-2 px-2.5 py-2 border-b border-slate-100 dark:border-slate-800/80 mb-1">
        <span className="text-xs font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
          Online Now
        </span>
        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
          {activeCount} active
          {idleCount > 0 ? ` · ${idleCount} idle` : ""}
        </span>
      </div>

      <ul className="max-h-80 overflow-y-auto space-y-0.5 pr-0.5">
        {users.map((user) => {
          const isMe = user.userId === currentUserId;
          const isIdle = user.status === "idle";
          return (
            <li
              key={user.userId}
              className={cn(
                "flex items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 transition-colors",
                isMe
                  ? "bg-emerald-50/60 dark:bg-emerald-950/30"
                  : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
              )}
            >
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <PlayerAvatar
                  name={user.displayName}
                  avatarUrl={user.avatarUrl}
                  size="sm"
                  presenceStatus={user.status}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={cn(
                        "text-xs font-bold truncate",
                        isIdle
                          ? "text-slate-500 dark:text-slate-400"
                          : "text-slate-900 dark:text-slate-100"
                      )}
                      title={user.displayName}
                    >
                      {user.displayName}
                    </span>
                    {isMe && (
                      <span className="shrink-0 text-[10px] font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                        (You)
                      </span>
                    )}
                  </div>
                  <span className="block text-[10px] font-mono text-slate-500 dark:text-slate-400">
                    {isIdle ? "Idle" : "Active"}
                  </span>
                </div>
              </div>

              <div className="shrink-0">
                {user.role === "admin" ? (
                  <Badge variant="volt" className="text-[9px] font-mono py-0 px-1.5">
                    ADMIN
                  </Badge>
                ) : user.skillRating !== null ? (
                  <Badge variant="outline" className="text-[9px] font-mono py-0 px-1.5">
                    ★ {formatRating(user.skillRating)}
                  </Badge>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function OnlineUsersPill({
  currentUserId,
}: {
  currentUserId: string;
}) {
  const { totalCount, isSynced, syncEpoch } = useOnlineCount();
  const [openSyncEpoch, setOpenSyncEpoch] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const isVisible = isSynced && totalCount > 0;
  const isOpen = isVisible && openSyncEpoch === syncEpoch;

  useEffect(() => {
    if (!isOpen) return;
    function handleClickOutside(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpenSyncEpoch(null);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen]);

  if (!isVisible) {
    return null;
  }

  const handleClose = () => {
    setOpenSyncEpoch(null);
    buttonRef.current?.focus();
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        ref={buttonRef}
        type="button"
        onClick={() =>
          setOpenSyncEpoch((prev) => (prev === syncEpoch ? null : syncEpoch))
        }
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-label={`${totalCount} ${totalCount === 1 ? "player" : "players"} online`}
        title={`${totalCount} online`}
        className={cn(
          "flex items-center gap-1.5 rounded-full border px-2.5 sm:px-3 py-1 text-xs font-mono font-bold transition-colors cursor-pointer shadow-2xs select-none whitespace-nowrap",
          isOpen
            ? "border-emerald-500/60 bg-emerald-100/80 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300"
            : "border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 hover:border-emerald-500/50"
        )}
      >
        <span className="relative flex h-2 w-2 shrink-0" aria-hidden>
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
        </span>
        <span className="tabular-nums">{totalCount}</span>
        <span className="hidden sm:inline">online</span>
      </button>

      {isOpen && (
        <OnlineUsersPopover
          currentUserId={currentUserId}
          onClose={handleClose}
        />
      )}
    </div>
  );
}
