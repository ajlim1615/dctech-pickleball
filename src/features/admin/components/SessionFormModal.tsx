"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  SlidersHorizontal,
  ClipboardList,
  X,
} from "@/components/ui/icons";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { VenuePicker } from "@/features/venues/components/VenuePicker";
import { SessionEventDetailsFields } from "@/features/sessions/components/SessionEventDetailsFields";
import {
  ADMIN_MORE_MATCHING_STYLES,
  ADMIN_PRIMARY_MATCHING_STYLES,
  MATCHING_STYLE_REGISTRY,
} from "@/features/queue/constants/matchingStyles";
import { DEFAULT_COURT_COUNT } from "@/lib/constants";
import { describeRule } from "@/features/matches/utils/scoring";
import { COURT_NAME_MAX, courtNameField } from "@/features/sessions/utils/courtNames";
import { toPHTDateTimeLocal } from "@/lib/timezone";
import {
  cleanSessionDescription,
  hasEventDetails,
  parseSessionMetadata,
} from "@/lib/utils";
import type { Session, Venue } from "@/types";

interface SessionFormModalProps {
  mode: "create" | "edit";
  isOpen: boolean;
  onClose: () => void;
  venues: Venue[];
  /** Existing session when editing, or template session when duplicating. */
  session?: Session | null;
  /** Most recent session for the 1-click "Copy last session" shortcut in create mode. */
  lastSession?: Session | null;
  /** The real courts in order, used when editing the live session. */
  liveCourtNames: string[];
  isSubmitting: boolean;
  errorMessage: string | null;
  onSubmit: (formData: FormData) => Promise<void>;
}

/** Suggests a clean default start/end window in PHT (next 7:00 PM – 10:00 PM). */
function defaultSessionWindow(): { start: string; end: string } {
  const nowPht = new Date(Date.now() + 8 * 60 * 60 * 1000);
  // If it's already past 7 PM PHT, default to tomorrow 7 PM.
  if (nowPht.getUTCHours() >= 19) {
    nowPht.setUTCDate(nowPht.getUTCDate() + 1);
  }
  const yyyy = nowPht.getUTCFullYear();
  const mm = String(nowPht.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(nowPht.getUTCDate()).padStart(2, "0");
  return {
    start: `${yyyy}-${mm}-${dd}T19:00`,
    end: `${yyyy}-${mm}-${dd}T22:00`,
  };
}

function summarizeEventDetails(meta: ReturnType<typeof parseSessionMetadata>): string {
  const d = meta.eventDetails;
  const parts: string[] = [];
  if (d.themeMen || d.themeWomen) {
    parts.push([d.themeMen && `Men: ${d.themeMen}`, d.themeWomen && `Women: ${d.themeWomen}`].filter(Boolean).join(" / "));
  } else if (d.theme) {
    parts.push(`Theme: ${d.theme}`);
  }
  if (d.fee) parts.push(d.fee);
  if (d.paymentQrUrl) parts.push("QR attached");
  if (d.inclusions && d.inclusions.length > 0) {
    parts.push(`${d.inclusions.length} ${d.inclusions.length === 1 ? "inclusion" : "inclusions"}`);
  }
  if (d.sponsor) parts.push(`Sponsor: ${d.sponsor}`);
  return parts.join(" · ");
}

export function SessionFormModal({
  mode,
  isOpen,
  onClose,
  venues,
  session,
  lastSession,
  liveCourtNames,
  isSubmitting,
  errorMessage,
  onSubmit,
}: SessionFormModalProps) {
  const initialMeta = parseSessionMetadata(session?.description);
  const isEdit = mode === "edit" && Boolean(session);
  const isLive = isEdit && session?.status === "active";

  const defaults = defaultSessionWindow();
  const initialCourtCount =
    initialMeta.courtCount ?? (isLive ? liveCourtNames.length : DEFAULT_COURT_COUNT);

  const [formKey, setFormKey] = useState(0);
  const [templateSession, setTemplateSession] = useState<Session | null>(session ?? null);

  const activeMeta = parseSessionMetadata(templateSession?.description);
  const [title, setTitle] = useState(isEdit ? session?.title ?? "" : templateSession ? `${templateSession.title}` : "");
  const [startTime, setStartTime] = useState(
    isEdit && session ? toPHTDateTimeLocal(session.start_time) : defaults.start
  );
  const [endTime, setEndTime] = useState(
    isEdit && session ? toPHTDateTimeLocal(session.end_time) : defaults.end
  );
  const [courtCount, setCourtCount] = useState<number>(initialCourtCount);
  // Keyed by slot. Names past the count are kept, so lowering then raising it loses nothing.
  const [courtNames, setCourtNames] = useState<Record<string, string>>(() =>
    isLive
      ? {
          ...Object.fromEntries(liveCourtNames.map((name, i) => [String(i + 1), name])),
          ...initialMeta.courtNames,
        }
      : initialMeta.courtNames
  );
  const [isRanked, setIsRanked] = useState<boolean>(activeMeta.isRanked);
  const [trackScores, setTrackScores] = useState<boolean>(activeMeta.trackScores);
  const [targetPoints, setTargetPoints] = useState<number>(activeMeta.targetPoints);
  const [winByTwo, setWinByTwo] = useState<boolean>(activeMeta.winByTwo);
  const [matchingMode, setMatchingMode] = useState<string>(activeMeta.matchingMode);
  const [skillSpread, setSkillSpread] = useState<string>(String(activeMeta.skillSpread));
  const [allowPartners, setAllowPartners] = useState<boolean>(activeMeta.allowPartners);
  const [showMoreModes, setShowMoreModes] = useState<boolean>(
    ADMIN_MORE_MATCHING_STYLES.some((s) => s.id === activeMeta.matchingMode)
  );

  // Progressive disclosure: keep the initial form focused on the 5 essentials.
  const [rulesOpen, setRulesOpen] = useState<boolean>(false);
  const [eventDetailsOpen, setEventDetailsOpen] = useState<boolean>(
    hasEventDetails(activeMeta.eventDetails) || Boolean(templateSession?.max_players)
  );
  const [activePreset, setActivePreset] = useState<"ranked" | "casual" | "paid" | "copied" | null>(
    isEdit ? null : "ranked"
  );

  function applyPreset(preset: "ranked" | "casual" | "paid") {
    setActivePreset(preset);
    if (preset === "ranked") {
      setIsRanked(true);
      setMatchingMode("balanced");
      setTrackScores(true);
      setTargetPoints(11);
      setWinByTwo(true);
      setAllowPartners(false);
    } else if (preset === "casual") {
      setIsRanked(false);
      setMatchingMode("social_mixer");
      setTrackScores(false);
      setTargetPoints(11);
      setWinByTwo(true);
      setAllowPartners(true);
    } else if (preset === "paid") {
      setIsRanked(false);
      setMatchingMode("balanced");
      setTrackScores(false);
      setTargetPoints(11);
      setWinByTwo(true);
      setAllowPartners(false);
      setEventDetailsOpen(true);
    }
  }

  function handleCopyLastSession() {
    if (!lastSession) return;
    const m = parseSessionMetadata(lastSession.description);
    setTemplateSession(lastSession);
    setTitle(lastSession.title);
    setCourtCount(m.courtCount ?? DEFAULT_COURT_COUNT);
    setCourtNames(m.courtNames);
    setIsRanked(m.isRanked);
    setTrackScores(m.trackScores);
    setTargetPoints(m.targetPoints);
    setWinByTwo(m.winByTwo);
    setMatchingMode(m.matchingMode);
    setSkillSpread(String(m.skillSpread));
    setAllowPartners(m.allowPartners);
    setShowMoreModes(ADMIN_MORE_MATCHING_STYLES.some((s) => s.id === m.matchingMode));
    setEventDetailsOpen(hasEventDetails(m.eventDetails) || Boolean(lastSession.max_players));
    setActivePreset("copied");
    setFormKey((k) => k + 1);
  }

  async function handleFormSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isSubmitting) return;
    const formData = new FormData(e.currentTarget);
    await onSubmit(formData);
  }

  const courtOptions = Array.from(new Set([2, 3, 4, 5, 6, courtCount])).sort((a, b) => a - b);
  const modeLabel =
    MATCHING_STYLE_REGISTRY[matchingMode as keyof typeof MATCHING_STYLE_REGISTRY]?.label ??
    "Balanced";
  const rulesSummary = [
    isRanked ? "Ranked" : "Casual",
    modeLabel,
    describeRule({ trackScores, targetPoints, winByTwo }),
    allowPartners ? "Partners allowed" : "Solo queue",
  ].join(" · ");
  const eventSummary = summarizeEventDetails(activeMeta);

  const inputClass =
    "w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20";

  return (
    <Modal isOpen={isOpen} onClose={onClose}>
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden cursor-default">
        {/* Header */}
        <div className="px-5 py-4 sm:px-6 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4 shrink-0">
          <div className="space-y-0.5">
            <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {isEdit ? "Edit session" : "Schedule a session"}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isEdit
                ? `Update schedule, game rules, or event details for "${session?.title}".`
                : "Set the basics below. Game rules and event details use sensible defaults and can be customized anytime."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close session form"
            className="h-8 w-8 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleFormSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="px-5 py-5 sm:px-6 overflow-y-auto flex-1 space-y-5">
            {errorMessage && (
              <div
                role="alert"
                className="rounded-xl border border-rose-500/30 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300"
              >
                {errorMessage}
              </div>
            )}

            {/* Quick Presets (Create mode only) */}
            {!isEdit && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-1">
                  Quick setup:
                </span>
                {(
                  [
                    { id: "ranked", label: "Ranked open play" },
                    { id: "casual", label: "Casual social" },
                    { id: "paid", label: "Paid event" },
                  ] as const
                ).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset.id)}
                    aria-pressed={activePreset === preset.id}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                      activePreset === preset.id
                        ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 font-semibold"
                        : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700"
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
                {lastSession && (
                  <button
                    type="button"
                    onClick={handleCopyLastSession}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                      activePreset === "copied"
                        ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 font-semibold"
                        : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700"
                    }`}
                    title={`Copy venue, courts, rules, and details from "${lastSession.title}"`}
                  >
                    <Copy className="h-3 w-3" aria-hidden />
                    <span>Copy last session</span>
                  </button>
                )}
              </div>
            )}

            {/* Section 1: Essentials (5 fields) */}
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="session-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Session name
                  </label>
                  <input
                    id="session-name"
                    type="text"
                    name="title"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Wednesday Open Play"
                    className={inputClass}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Venue
                  </label>
                  <VenuePicker
                    key={`${templateSession?.id ?? "new"}-${formKey}`}
                    venues={venues}
                    name="location"
                    defaultValue={templateSession?.location || "DCTECH Sports Arena"}
                    defaultVenueId={templateSession?.venue_id}
                    className="dark:bg-slate-950 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="session-start" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Starts
                  </label>
                  <input
                    id="session-start"
                    type="datetime-local"
                    name="startTime"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className={inputClass}
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="session-end" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Ends
                  </label>
                  <input
                    id="session-end"
                    type="datetime-local"
                    name="endTime"
                    required
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>

              {/* Courts: tactile segmented selector */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Courts reserved
                  </label>
                  <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                    {courtCount * 4} players playing at once
                  </span>
                </div>
                <input type="hidden" name="courtCount" value={String(courtCount)} />
                <div className="grid grid-cols-5 sm:grid-cols-6 gap-1.5">
                  {courtOptions.map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setCourtCount(n)}
                      aria-pressed={courtCount === n}
                      className={`h-10 rounded-lg border text-sm font-semibold tabular-nums transition-all active:scale-[0.98] cursor-pointer ${
                        courtCount === n
                          ? "border-emerald-500 bg-emerald-500 text-slate-950 font-bold"
                          : "border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700"
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isLive
                    ? "This session is live, so court changes apply immediately (busy courts cannot be removed)."
                    : "Applies only to this session when you start it."}
                </p>
              </div>

              <fieldset className="space-y-1.5">
                <legend className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Court names
                </legend>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {Array.from({ length: courtCount }, (_, i) => i + 1).map((slot) => (
                    <input
                      key={slot}
                      type="text"
                      name={courtNameField(slot)}
                      aria-label={`Name of court ${slot}`}
                      maxLength={COURT_NAME_MAX}
                      autoComplete="off"
                      value={courtNames[String(slot)] ?? ""}
                      onChange={(e) =>
                        setCourtNames((prev) => ({ ...prev, [String(slot)]: e.target.value }))
                      }
                      placeholder={`Court ${slot}`}
                      className={inputClass}
                    />
                  ))}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Use the names or numbers posted at the venue. Blank ones are called Court 1, Court 2 and so on.
                </p>
              </fieldset>
            </div>

            {/* Hidden inputs always submitted even when Game Rules is collapsed */}
            <input type="hidden" name="isRanked" value={String(isRanked)} />
            <input type="hidden" name="trackScores" value={String(trackScores)} />
            <input type="hidden" name="targetPoints" value={String(targetPoints)} />
            <input type="hidden" name="winByTwo" value={String(winByTwo)} />
            <input type="hidden" name="matchingStyle" value={matchingMode} />
            <input type="hidden" name="allowPartners" value={String(allowPartners)} />
            {(matchingMode === "skill_separated" || matchingMode === "skill_courts") && (
              <input type="hidden" name="skillSpread" value={skillSpread} />
            )}

            {/* Section 2: Game Rules (Progressive disclosure) */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 overflow-hidden">
              <button
                type="button"
                onClick={() => setRulesOpen((v) => !v)}
                aria-expanded={rulesOpen}
                className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-100/60 dark:hover:bg-slate-900/60 transition-colors cursor-pointer"
              >
                <div className="min-w-0 flex items-start gap-2.5">
                  <SlidersHorizontal className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" aria-hidden />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Game rules
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {rulesSummary}
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 shrink-0">
                  {rulesOpen ? "Done" : "Customize"}
                  {rulesOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                </span>
              </button>

              {rulesOpen && (
                <div className="px-4 pb-4 pt-3 border-t border-slate-200 dark:border-slate-800 space-y-4 bg-white dark:bg-slate-900/60">
                  {/* Ratings + Scoring */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Ratings
                      </label>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setIsRanked(true)}
                          className={`rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer ${
                            isRanked
                              ? "border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40 text-slate-900 dark:text-slate-100"
                              : "border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700"
                          }`}
                        >
                          <div className="text-xs font-semibold flex items-center gap-1">
                            {isRanked && <Check className="h-3 w-3 text-emerald-700 dark:text-emerald-400" />}
                            Ranked
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            Updates ratings
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsRanked(false)}
                          className={`rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer ${
                            !isRanked
                              ? "border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40 text-slate-900 dark:text-slate-100"
                              : "border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700"
                          }`}
                        >
                          <div className="text-xs font-semibold flex items-center gap-1">
                            {!isRanked && <Check className="h-3 w-3 text-emerald-700 dark:text-emerald-400" />}
                            Casual
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            Just for fun
                          </div>
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Scoring
                      </label>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setTrackScores(true)}
                          className={`rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer ${
                            trackScores
                              ? "border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40 text-slate-900 dark:text-slate-100"
                              : "border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700"
                          }`}
                        >
                          <div className="text-xs font-semibold">Track points</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            Record scores
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => setTrackScores(false)}
                          className={`rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer ${
                            !trackScores
                              ? "border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40 text-slate-900 dark:text-slate-100"
                              : "border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700"
                          }`}
                        >
                          <div className="text-xs font-semibold">Win / loss</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            Pick winner only
                          </div>
                        </button>
                      </div>

                      {trackScores && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-800 p-0.5 text-[11px]">
                            {[11, 6].map((pts) => (
                              <button
                                key={pts}
                                type="button"
                                onClick={() => {
                                  setTargetPoints(pts);
                                  setWinByTwo(pts === 11);
                                }}
                                className={`rounded-md px-2.5 py-1 font-semibold cursor-pointer ${
                                  targetPoints === pts
                                    ? "bg-emerald-500 text-slate-950"
                                    : "text-slate-600 dark:text-slate-400"
                                }`}
                              >
                                {pts} pts
                              </button>
                            ))}
                          </div>
                          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={winByTwo}
                              onChange={(e) => setWinByTwo(e.target.checked)}
                              className="h-3.5 w-3.5 rounded accent-emerald-500"
                            />
                            Win by 2
                          </label>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Matchmaking */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Game mode
                      </label>
                      <Link
                        href="/guide?tab=matchstyles"
                        className="text-[11px] text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
                      >
                        What do these mean?
                        <ExternalLink className="h-3 w-3" />
                      </Link>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {ADMIN_PRIMARY_MATCHING_STYLES.map((style) => {
                        const selected = matchingMode === style.id;
                        return (
                          <button
                            key={style.id}
                            type="button"
                            onClick={() => setMatchingMode(style.id)}
                            className={`rounded-lg border p-2.5 text-left transition-colors cursor-pointer ${
                              selected
                                ? "border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40"
                                : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                            }`}
                          >
                            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1">
                              {selected && <Check className="h-3 w-3 text-emerald-700 dark:text-emerald-400 shrink-0" />}
                              <span>{style.label}</span>
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                              {style.adminSummary}
                            </p>
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowMoreModes((v) => !v)}
                      className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                    >
                      {showMoreModes ? "Hide extra game modes" : "More game modes (King/Queen, Winners/Losers…)"}
                      {showMoreModes ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                    </button>

                    {showMoreModes && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                        {ADMIN_MORE_MATCHING_STYLES.map((style) => {
                          const selected = matchingMode === style.id;
                          return (
                            <button
                              key={style.id}
                              type="button"
                              onClick={() => setMatchingMode(style.id)}
                              className={`rounded-lg border p-2.5 text-left transition-colors cursor-pointer ${
                                selected
                                  ? "border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40"
                                  : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                              }`}
                            >
                              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1">
                                {selected && <Check className="h-3 w-3 text-emerald-700 dark:text-emerald-400 shrink-0" />}
                                <span>{style.label}</span>
                              </div>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                                {style.adminSummary}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Skill Spread (only for skill-grouped modes) */}
                  {(matchingMode === "skill_separated" || matchingMode === "skill_courts") && (
                    <div className="space-y-1">
                      <label htmlFor="skill-spread" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Max rating gap
                      </label>
                      <input
                        id="skill-spread"
                        type="number"
                        step={0.25}
                        min={0.25}
                        max={2}
                        value={skillSpread}
                        onChange={(e) => setSkillSpread(e.target.value)}
                        className={`${inputClass} max-w-[140px] tabular-nums`}
                      />
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Players more than this apart in rating will not share a court.
                      </p>
                    </div>
                  )}

                  {/* Partners */}
                  <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={allowPartners}
                      onChange={(e) => setAllowPartners(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded accent-emerald-500 shrink-0"
                    />
                    <span className="text-xs leading-snug">
                      <span className="font-semibold text-slate-900 dark:text-slate-100 block">
                        Allow partner sign-ups
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">
                        Players can join with an employee or guest and stay on the same team.
                      </span>
                    </span>
                  </label>
                </div>
              )}
            </div>

            {/* Section 3: Event Details (Progressive disclosure — keeps mounted when open, hidden inputs preserved) */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 overflow-hidden">
              <button
                type="button"
                onClick={() => setEventDetailsOpen((v) => !v)}
                aria-expanded={eventDetailsOpen}
                className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-100/60 dark:hover:bg-slate-900/60 transition-colors cursor-pointer"
              >
                <div className="min-w-0 flex items-start gap-2.5">
                  <ClipboardList className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" aria-hidden />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Event details{" "}
                      <span className="font-normal text-slate-500 dark:text-slate-400">(optional)</span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {eventSummary || "Dress code, fee, payment QR, player limit, sponsor"}
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 shrink-0">
                  {eventDetailsOpen ? "Hide" : eventSummary ? "Edit" : "Add"}
                  {eventDetailsOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                </span>
              </button>

              {/* Kept mounted with CSS `hidden` so switching collapsed/open never wipes filled inputs */}
              <div
                className={
                  eventDetailsOpen
                    ? "px-4 pb-4 pt-1 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60"
                    : "hidden"
                }
              >
                <SessionEventDetailsFields
                  key={`${templateSession?.id ?? "new"}-${formKey}`}
                  defaultValues={activeMeta.eventDetails}
                  defaultMaxPlayers={templateSession?.max_players}
                  inputSurfaceClass="bg-slate-50 dark:bg-slate-950"
                />
              </div>
            </div>

            {/* Section 4: Notes */}
            <div className="space-y-1.5">
              <label htmlFor="session-notes" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Notes <span className="font-normal text-slate-500 dark:text-slate-400">(optional)</span>
              </label>
              <textarea
                id="session-notes"
                key={`notes-${templateSession?.id ?? "new"}-${formKey}`}
                name="description"
                rows={2}
                defaultValue={cleanSessionDescription(templateSession?.description)}
                placeholder="Any extra announcements or reminders for players"
                className={inputClass}
              />
            </div>
          </div>

          {/* Sticky Footer */}
          <div className="px-5 py-3.5 sm:px-6 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 flex items-center justify-end gap-2.5 shrink-0">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onClose}
              disabled={isSubmitting}
              className="text-xs cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="volt"
              size="sm"
              loading={isSubmitting}
              disabled={isSubmitting}
              className="font-bold text-xs px-5 cursor-pointer"
            >
              {isSubmitting
                ? isEdit
                  ? "Saving…"
                  : "Creating…"
                : isEdit
                  ? "Save changes"
                  : "Create session"}
            </Button>
          </div>
        </form>
      </div>
    </Modal>
  );
}
