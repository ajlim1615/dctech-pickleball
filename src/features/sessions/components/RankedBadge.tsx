import { Trophy, Smile, LayoutGrid, Shuffle } from "@/components/ui/icons";
import { parseSessionMetadata } from "@/lib/utils";
import { DEFAULT_COURT_COUNT } from "@/lib/constants";
import { MATCHING_STYLE_REGISTRY } from "@/features/queue/constants/matchingStyles";

/** Information tags are neutral, so status colors and the main button stand out. */
const INFO_TAG = {
  light: "border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300",
  dark: "border-white/15 bg-white/[0.06] text-slate-200",
};

/** Plain information tag, matching the badges below. */
export function InfoTag({ children }: { children: React.ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-mono font-extrabold uppercase tracking-wide ${INFO_TAG.light}`}
    >
      {children}
    </span>
  );
}

/** Queue matchmaking style (e.g. Balanced, Social Mix, Skill Separated) at a glance. */
export function QueueModeBadge({ description, onDark = false }: { description?: string | null; onDark?: boolean }) {
  const mode = parseSessionMetadata(description).matchingMode;
  const meta = MATCHING_STYLE_REGISTRY[mode];
  const tone = onDark ? INFO_TAG.dark : INFO_TAG.light;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-mono font-extrabold uppercase tracking-wide ${tone}`}
      title={`Game mode: ${meta.label} — ${meta.adminSummary}`}
    >
      <Shuffle className="h-3 w-3" aria-hidden />
      {meta.label}
    </span>
  );
}

/** Courts a session runs on, from its saved settings (older sessions: the default). */
export function sessionCourtCount(description?: string | null): number {
  return parseSessionMetadata(description).courtCount ?? DEFAULT_COURT_COUNT;
}

/**
 * Number of courts a session runs on. Upcoming sessions show their own setting;
 * pass `count` for a live session to show the courts actually in use.
 */
export function CourtsBadge({
  description,
  count,
  onDark = false,
}: {
  description?: string | null;
  count?: number;
  onDark?: boolean;
}) {
  const n = count ?? sessionCourtCount(description);
  const tone = onDark ? INFO_TAG.dark : INFO_TAG.light;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-mono font-extrabold uppercase tracking-wide ${tone}`}
      title={`${n} ${n === 1 ? "court" : "courts"}: up to ${n * 4} players at once`}
    >
      <LayoutGrid className="h-3 w-3" aria-hidden />
      {n} {n === 1 ? "court" : "courts"}
    </span>
  );
}

/**
 * Ranked (games change ratings) or Casual (they don't), at a glance.
 * The icon and label tell them apart; the color stays neutral.
 * `onDark` is for the always-dark home hero.
 */
export function RankedBadge({ description, onDark = false }: { description?: string | null; onDark?: boolean }) {
  const ranked = parseSessionMetadata(description).isRanked;
  const tone = onDark ? INFO_TAG.dark : INFO_TAG.light;
  const Icon = ranked ? Trophy : Smile;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-mono font-extrabold uppercase tracking-wide ${tone}`}
      title={ranked ? "Ranked: games change player ratings" : "Casual: games don't change ratings"}
    >
      <Icon className="h-3 w-3" aria-hidden />
      {ranked ? "Ranked" : "Casual"}
    </span>
  );
}
