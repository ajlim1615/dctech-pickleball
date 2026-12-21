import Link from "next/link";
import { formatPHTTime } from "@/lib/timezone";
import { parseSessionMetadata } from "@/lib/utils";
import { describeRule } from "@/features/matches/utils/scoring";
import { MATCHING_STYLE_REGISTRY } from "@/features/queue/constants/matchingStyles";
import { DEFAULT_COURT_COUNT } from "@/lib/constants";
import { VenueLocationLink } from "@/features/venues/components/VenueLocationLink";
import { SessionEventDetailsDisplay } from "./SessionEventDetailsDisplay";
import type { Session, Venue } from "@/types";

/** Ranked/Casual, queue mode, scoring rule, and courts as a clean typographic line (no pill soup). */
export function SessionRuleChips({ description }: { description?: string | null }) {
  const meta = parseSessionMetadata(description);
  const modeMeta = MATCHING_STYLE_REGISTRY[meta.matchingMode];
  const courts = meta.courtCount ?? DEFAULT_COURT_COUNT;
  return (
    <p
      className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400"
      title={`Game mode: ${modeMeta.label} — ${modeMeta.adminSummary}`}
    >
      <span className="font-semibold text-slate-700 dark:text-slate-200">
        {meta.isRanked ? "Ranked" : "Casual"}
      </span>
      <span aria-hidden>·</span>
      <span>{modeMeta.label}</span>
      <span aria-hidden>·</span>
      <span className="first-letter:uppercase">{describeRule(meta)}</span>
      <span aria-hidden>·</span>
      <span className="tabular-nums">
        {courts} {courts === 1 ? "court" : "courts"}
      </span>
    </p>
  );
}

function phtDateParts(iso: string) {
  const d = new Date(iso);
  const part = (opts: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", ...opts }).format(d);
  return { weekday: part({ weekday: "short" }), day: part({ day: "numeric" }), month: part({ month: "short" }) };
}

/** One session in a list: date block, title, rules, time, and its actions. */
export function SessionRow({
  session,
  venues = [],
  muted,
  rsvpCount,
  children,
}: {
  session: Session;
  venues?: Venue[];
  muted?: boolean;
  /** People who said they're going; shown when above zero. */
  rsvpCount?: number;
  children: React.ReactNode;
}) {
  const { weekday, day, month } = phtDateParts(session.start_time);
  return (
    <li className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 p-4">
      <div className="flex items-center gap-4 min-w-0 flex-1">
        <div
          className={`flex w-14 shrink-0 flex-col items-center rounded-lg border py-1.5 ${
            muted
              ? "border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400"
              : "border-emerald-500/40 text-slate-900 dark:text-slate-100"
          }`}
        >
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{weekday}</span>
          <span className="text-xl font-bold leading-none tabular-nums">{day}</span>
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{month}</span>
        </div>
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
            <Link
              href={`/sessions/${session.id}`}
              className={`truncate text-base font-bold tracking-tight hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors ${
                muted ? "text-slate-600 dark:text-slate-300" : "text-slate-900 dark:text-slate-100"
              }`}
            >
              {session.title}
            </Link>
            {rsvpCount ? (
              <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                {rsvpCount} going
              </span>
            ) : null}
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {formatPHTTime(session.start_time)} – {formatPHTTime(session.end_time)} ·{" "}
            <VenueLocationLink
              location={session.location || "DCTECH Sports Arena"}
              venueId={session.venue_id}
              venues={venues}
            />
          </p>
          {!muted && <SessionRuleChips description={session.description} />}
          {!muted && <SessionEventDetailsDisplay description={session.description} variant="compact" />}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 sm:justify-end">{children}</div>
    </li>
  );
}
