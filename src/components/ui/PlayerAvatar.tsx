"use client";

import type { PresenceStatus } from "@/features/presence/utils/presenceUtils";

const SIZE_CLASS = {
  xs: "h-6 w-6 text-[11px]",
  sm: "h-7 w-7 text-[11px]",
  md: "h-9 w-9 text-[11px]",
} as const;

const DOT_SIZE_CLASS = {
  xs: "h-2 w-2",
  sm: "h-2 w-2",
  md: "h-2.5 w-2.5",
} as const;

/** Circular player avatar with initials fallback when no photo is set. */
export function PlayerAvatar({
  name,
  avatarUrl,
  size = "sm",
  className = "",
  presenceStatus = null,
}: {
  name: string;
  avatarUrl?: string | null;
  size?: keyof typeof SIZE_CLASS;
  className?: string;
  presenceStatus?: PresenceStatus | null;
}) {
  const initials = (name || "P").trim().slice(0, 2).toUpperCase();
  const base = `${SIZE_CLASS[size]} rounded-full border border-slate-200 dark:border-slate-700 shrink-0 ${className}`;

  const avatarEl = avatarUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={avatarUrl}
      alt={name}
      loading="lazy"
      decoding="async"
      className={`${base} object-cover bg-slate-100 dark:bg-slate-800`}
    />
  ) : (
    <span
      aria-hidden
      className={`${base} bg-slate-100 dark:bg-slate-800 inline-flex items-center justify-center font-mono font-bold text-emerald-700 dark:text-emerald-400`}
    >
      {initials}
    </span>
  );

  if (!presenceStatus) {
    return avatarEl;
  }

  const isActive = presenceStatus === "active";
  const statusLabel = isActive ? "Online" : "Idle";

  return (
    <span className="relative inline-flex shrink-0">
      {avatarEl}
      <span
        role="img"
        title={statusLabel}
        aria-label={statusLabel}
        className={`absolute bottom-0 right-0 block rounded-full ring-2 ring-white dark:ring-slate-900 ${
          DOT_SIZE_CLASS[size]
        } ${isActive ? "bg-emerald-500" : "bg-amber-400"}`}
      />
    </span>
  );
}
