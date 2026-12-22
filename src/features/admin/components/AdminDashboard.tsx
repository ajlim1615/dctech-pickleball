"use client";

import { useState, useEffect, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { RATING_RULES } from "@/features/rankings/ratingConfig";
import {
  Calendar,
  Users,
  Plus,
  Check,
  Activity,
  UserPlus,
  BookOpen,
  Download,
  Edit3,
  Pencil,
  ExternalLink,
  AlertTriangle,
  History,
  MapPin,
  Copy,
  X,
} from "@/components/ui/icons";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { PlayerPhotoViewer, type PhotoTarget } from "@/features/players/components/PlayerPhotoViewer";
import { PlayerDirectory } from "./PlayerDirectory";
import { AdminRulesGuide } from "./AdminRulesGuide";
import { SessionFormModal } from "./SessionFormModal";
import { RATING_PRESETS, ratingLevel } from "../utils/playerDirectory";
import { CourtStatusIndicator } from "@/components/layout/CourtStatusIndicator";
import {
  toggleCourtStatus,
  updatePlayerRole,
  adjustPlayerRating,
  resetPlayerPassword,
  resetSessionQueue,
  assignStaffToCourt,
  setRentedCourtCount,
  createWalkInPlayer,
  updatePlayerDetails,
  togglePlayerActiveStatus,
  cancelSession,
  editSession,
} from "../api/adminActions";
import { createSession } from "@/features/sessions/api/sessionActions";
import { applySessionCourtNames, formatRating, parseSessionMetadata } from "@/lib/utils";
import {
  formatPHTDate,
  formatPHTTime,
  getPHTTodayString,
} from "@/lib/timezone";
import type { CourtStatus, UserRole, Profile, Session, ActiveCourtView, Venue } from "@/types";
import { SessionRow, SessionRuleChips } from "@/features/sessions/components/SessionRow";
import { SessionEventDetailsDisplay } from "@/features/sessions/components/SessionEventDetailsDisplay";
import { AdminAuditView } from "@/features/activity/components/AdminAuditView";
import { AdminVenuesSection } from "@/features/venues/components/AdminVenuesSection";

interface AdminDashboardProps {
  initialEmployees?: Profile[];
  initialSessions?: Session[];
  initialCourts?: ActiveCourtView[];
  initialVenues?: Venue[];
  /** RSVP head count per upcoming session. */
  rsvpCounts?: Record<string, number>;
  /** Signed in as admin@dctechmicro.com: the only account that can change a player's rating, name, photo or role, or reset a password. */
  isSystemAdmin?: boolean;
}

export function AdminDashboard({
  initialEmployees = [],
  initialSessions = [],
  initialCourts = [],
  initialVenues = [],
  rsvpCounts = {},
  isSystemAdmin: viewerIsSystemAdmin = false,
}: AdminDashboardProps) {
  const router = useRouter();
  const [venues, setVenues] = useState<Venue[]>(initialVenues);
  const [activeTab, setActiveTab] = useState<"sessions" | "venues" | "players" | "guide" | "activity">("sessions");
  const [notification, setNotification] = useState<string | null>(null);

  // Fast-Add Employee State
  const [isAddingPlayer, setIsAddingPlayer] = useState(false);
  const [walkInName, setWalkInName] = useState("");
  const [walkInEmail, setWalkInEmail] = useState("");
  const [walkInRating, setWalkInRating] = useState<number>(3.0);

  // Edit Player Details State (Name & Email)
  const [editingPlayer, setEditingPlayer] = useState<Profile | null>(null);
  const [editPlayerName, setEditPlayerName] = useState("");
  const [editPlayerEmail, setEditPlayerEmail] = useState("");
  const [isUpdatingPlayer, setIsUpdatingPlayer] = useState(false);

  // Player Tier Category Filter State (Combobox)
  // Change-rating dialog (System Admin)
  const [ratingTarget, setRatingTarget] = useState<Profile | null>(null);
  const [ratingDraft, setRatingDraft] = useState("");
  const [ratingError, setRatingError] = useState<string | null>(null);
  const [isSavingRating, setIsSavingRating] = useState(false);

  // Session modal state (unified for Create, Duplicate, and Edit)
  const [sessionModal, setSessionModal] = useState<{
    mode: "create" | "edit";
    session?: Session | null;
  } | null>(null);
  const [sessionFormError, setSessionFormError] = useState<string | null>(null);
  const [isSubmittingSession, setIsSubmittingSession] = useState(false);
  const [isConfirmModalSubmitting, setIsConfirmModalSubmitting] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [isScalingCourts, setIsScalingCourts] = useState(false);
  const [isExportingRoster, setIsExportingRoster] = useState(false);
  const [wantsOnboardingStrip, setShowOnboardingStrip] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    try {
      return window.localStorage.getItem("dctech_admin_guide_dismissed") !== "1";
    } catch {
      return true;
    }
  });

  // The server can't know it was dismissed, so it shows only once the page is running.
  const hydrated = useSyncExternalStore(() => () => {}, () => true, () => false);
  const showOnboardingStrip = hydrated && wantsOnboardingStrip;

  function dismissOnboardingStrip() {
    setShowOnboardingStrip(false);
    try {
      window.localStorage.setItem("dctech_admin_guide_dismissed", "1");
    } catch {
      // ignore storage errors
    }
  }

  // Clean confirmation modal state (replaces raw window.confirm)
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmLabel?: string;
    isDestructive?: boolean;
    action: () => Promise<void>;
  } | null>(null);

  const [arenaCourts, setCourts] = useState<
    { id: string; name: string; sort_order?: number | null; status: CourtStatus; surface: string; assignedStaffId?: string | null }[]
  >(
    initialCourts.map((c) => ({
      id: c.id,
      name: c.name,
      sort_order: c.sort_order,
      status: c.status,
      surface: c.surface_type || "Standard Court",
      assignedStaffId: (c as any).assigned_staff_id || null,
    }))
  );

  const [sessions, setSessions] = useState<Session[]>(initialSessions);
  const activeSession = sessions.find((s) => s.status === "active");
  // Named the way the live session names them.
  const courts = applySessionCourtNames(arenaCourts, parseSessionMetadata(activeSession?.description).courtNames);
  const lastSession =
    [...sessions].sort((a, b) => b.start_time.localeCompare(a.start_time))[0] ?? null;
  const [employees, setEmployees] = useState<Profile[]>(initialEmployees);
  const [photoTarget, setPhotoTarget] = useState<PhotoTarget | null>(null);

  function getStarSkillInfo(rating?: number | null) {
    const r = Number(rating || 0);
    if (r <= 0) return { stars: 0, label: "Set skill", dupr: 2.0 };
    if (r < 2.25) return { stars: 1, label: "Beginner (2.0)", dupr: 2.0 };
    if (r < 2.75) return { stars: 2, label: "Adv. Beginner (2.5)", dupr: 2.5 };
    if (r < 3.25) return { stars: 3, label: "Intermediate (3.0)", dupr: 3.0 };
    if (r < 3.75) return { stars: 4, label: "Adv. Intermediate (3.5)", dupr: 3.5 };
    if (r < 4.25) return { stars: 5, label: "Advanced (4.0)", dupr: 4.0 };
    return { stars: 6, label: "Expert (4.5+)", dupr: 4.5 };
  }

  useEffect(() => {
    setCourts(
      initialCourts.map((c) => ({
        id: c.id,
        name: c.name,
        sort_order: c.sort_order,
        status: c.status,
        surface: c.surface_type || "Standard Court",
        assignedStaffId: (c as any).assigned_staff_id || null,
      }))
    );
  }, [initialCourts]);

  useEffect(() => {
    setSessions(initialSessions);
  }, [initialSessions]);

  useEffect(() => {
    setEmployees(initialEmployees);
  }, [initialEmployees]);

  async function handleToggleStatus(courtId: string, newStatus: CourtStatus) {
    setCourts((prev) =>
      prev.map((c) => (c.id === courtId ? { ...c, status: newStatus } : c))
    );
    await toggleCourtStatus(courtId, newStatus);
    showNotice(`${courts.find((c) => c.id === courtId)?.name ?? "Court"} set to ${newStatus === "available" ? "open" : newStatus}`);
  }

  const playerName = (p?: Profile) => p?.full_name || p?.display_name || "this player";

  /** System Admin only. Asks first: making someone an admin gives them the whole admin panel. */
  function handleRoleChange(userId: string, newRole: UserRole) {
    const emp = employees.find((e) => e.id === userId);
    if (!emp || emp.role === newRole) return;
    const name = playerName(emp);
    const promoting = newRole === "admin";
    setConfirmModal({
      isOpen: true,
      title: promoting ? `Make ${name} an admin?` : `Make ${name} a player?`,
      message: promoting
        ? `${name} will be able to run sessions, score games and manage the line. Only the System Admin can change ratings, names, photos and roles.`
        : `${name} will lose access to the Admin panel and go back to being a player.`,
      confirmLabel: promoting ? "Make admin" : "Make player",
      isDestructive: !promoting,
      action: async () => {
        const res = await updatePlayerRole(userId, newRole);
        if (res?.error) {
          showNotice(`Error: ${res.error}`);
          return;
        }
        setEmployees((prev) => prev.map((e) => (e.id === userId ? { ...e, role: newRole } : e)));
        showNotice(`${name} is now ${promoting ? "an admin" : "a player"}.`);
      },
    });
  }

  /** System Admin only. The dialog is the confirmation; the table changes once the server agrees. */
  async function saveRating() {
    if (!ratingTarget) return;
    const value = Number(ratingDraft);
    if (ratingDraft.trim() === "" || !Number.isFinite(value) || value < RATING_RULES.min || value > RATING_RULES.max) {
      setRatingError(`Enter a rating from ${RATING_RULES.min.toFixed(2)} to ${RATING_RULES.max.toFixed(2)}.`);
      return;
    }
    const rounded = Math.round(value * 100) / 100;
    const target = ratingTarget;
    if (rounded === Number(target.skill_rating)) {
      setRatingTarget(null);
      return;
    }
    setIsSavingRating(true);
    const res = await adjustPlayerRating(target.id, rounded);
    setIsSavingRating(false);
    if (res?.error) {
      setRatingError(res.error);
      return;
    }
    setEmployees((prev) => prev.map((e) => (e.id === target.id ? { ...e, skill_rating: rounded } : e)));
    setRatingTarget(null);
    showNotice(`${playerName(target)}'s rating is now ${formatRating(rounded)}.`);
  }

  /** Any admin can switch an account on or off (it can be switched back any time). */
  async function toggleActive(emp: Profile) {
    const name = playerName(emp);
    const nextState = !emp.is_active;
    setEmployees((prev) => prev.map((e) => (e.id === emp.id ? { ...e, is_active: nextState } : e)));
    const res = await togglePlayerActiveStatus(emp.id, nextState);
    if (res?.error) {
      setEmployees((prev) => prev.map((e) => (e.id === emp.id ? { ...e, is_active: !nextState } : e)));
      showNotice(`Error: ${res.error}`);
    } else {
      showNotice(`${name}'s account is now ${nextState ? "on" : "off"}.`);
    }
  }

  /** System Admin only. Puts the shared starting password back; they set a new one on next sign-in. */
  function handleResetPassword(emp: Profile) {
    const name = playerName(emp);
    setConfirmModal({
      isOpen: true,
      title: `Reset ${name}'s password?`,
      message: `Their password goes back to the starting password shown on the sign-in page. They'll have to choose a new password the next time they sign in. Tell ${name} directly; no email is sent.`,
      confirmLabel: "Reset password",
      isDestructive: true,
      action: async () => {
        const res = await resetPlayerPassword(emp.id);
        if (res?.error) {
          showNotice(`Error: ${res.error}`);
          return;
        }
        showNotice(`${name}'s password was reset. They'll set a new one when they sign in.`);
      },
    });
  }

  async function handleSessionModalSubmit(formData: FormData) {
    if (!sessionModal || isSubmittingSession) return;
    setIsSubmittingSession(true);
    setSessionFormError(null);
    try {
      if (sessionModal.mode === "edit" && sessionModal.session) {
        const res = await editSession(sessionModal.session.id, formData);
        if (res?.error) {
          setSessionFormError(res.error);
          return;
        }
        setSessionModal(null);
        showNotice(
          "warning" in res && res.warning ? res.warning : "Session updated."
        );
      } else {
        const res = await createSession(formData);
        if (res?.error) {
          setSessionFormError(res.error);
          return;
        }
        setSessionModal(null);
        showNotice("Session scheduled.");
      }
    } finally {
      setIsSubmittingSession(false);
    }
  }

  function handleResetQueue() {
    const targetSessionId = activeSession?.id || sessions[0]?.id;
    if (!targetSessionId) {
      showNotice("No live session, so there's no queue to clear.");
      return;
    }

    setConfirmModal({
      isOpen: true,
      title: "Clear the queue?",
      message: "Everyone waiting is taken out of the queue. Finished games are kept.",
      confirmLabel: "Yes, Reset Queue",
      isDestructive: true,
      action: async () => {
        await resetSessionQueue(targetSessionId);
        showNotice("Session queue has been cleared.");
        router.refresh();
      },
    });
  }

  function handleStartSession(session: Session) {
    // Starting happens on the session page, where you tick who's at the courts.
    const pickWhosHere = async () => router.push(`/sessions/${session.id}?start=1`);
    // Only one session can be live; starting another ends the current one.
    if (activeSession && activeSession.id !== session.id) {
      setConfirmModal({
        isOpen: true,
        title: `Start "${session.title}"?`,
        message: `"${activeSession.title}" is still live. Starting this session will end it, free its courts and clear its queue. Next you'll pick who's here.`,
        confirmLabel: "Continue",
        isDestructive: true,
        action: pickWhosHere,
      });
      return;
    }
    pickWhosHere();
  }

  function handleCancelSession(session: Session) {
    setConfirmModal({
      isOpen: true,
      title: `Cancel "${session.title}"?`,
      message: "Players will see it as cancelled. This can't be undone.",
      confirmLabel: "Yes, Cancel Session",
      isDestructive: true,
      action: async () => {
        setSessions((prev) =>
          prev.map((item) => (item.id === session.id ? { ...item, status: "cancelled" } : item))
        );
        await cancelSession(session.id);
        showNotice(`Session "${session.title}" cancelled.`);
      },
    });
  }

  async function handleCourtScale(num: number) {
    setIsScalingCourts(true);
    const res = await setRentedCourtCount(num, "Standard Court");
    setIsScalingCourts(false);
    if (res?.error) {
      showNotice(`Error: ${res.error}`);
    } else if (res?.courts) {
      setCourts(
        res.courts.map((c: any) => ({
          id: c.id,
          name: c.name,
          sort_order: c.sort_order,
          status: c.status,
          surface: c.surface_type || "Standard Court",
          assignedStaffId: c.assigned_staff_id || null,
        }))
      );
      showNotice(`Now using ${num} courts.`);
      router.refresh();
    }
  }

  async function handleExportRoster() {
    setIsExportingRoster(true);
    try {
      const dataToExport = employees.map((emp) => {
        const starInfo = getStarSkillInfo(emp.skill_rating);
        const winRate =
          emp.games_played > 0
            ? `${Math.round((emp.games_won / emp.games_played) * 100)}%`
            : "N/A";
        return {
          "Full Name": emp.full_name || "N/A",
          "Display Name": emp.display_name || "N/A",
          "Email": emp.email || "Unregistered",
          "Role": emp.role.toUpperCase(),
          "Rating": Number(emp.skill_rating || 2.0).toFixed(2),
          "Skill Tier": starInfo.label,
          "Games Played": emp.games_played || 0,
          "Games Won": emp.games_won || 0,
          "Win Rate": winRate,
          "Status": emp.is_active ? "Active" : "Inactive",
        };
      });

      const XLSX = await import("xlsx");
      const worksheet = XLSX.utils.json_to_sheet(dataToExport);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "DCTECH Pickleball Roster");
      XLSX.writeFile(
        workbook,
        `dctech_pickleball_roster_${getPHTTodayString()}.xlsx`
      );
      showNotice("Roster exported to Excel.");
    } catch (err: any) {
      showNotice(`Export failed: ${err.message}`);
    } finally {
      setIsExportingRoster(false);
    }
  }

  function showNotice(msg: string) {
    setActionMessage(msg);
    // Errors stay up longer so they can be read.
    setTimeout(() => setActionMessage(null), /^error/i.test(msg) ? 7000 : 3500);
  }

  return (
    // Extra bottom space so the last row never ends up under the floating Chat button.
    <div className="mx-auto max-w-5xl px-4 pt-8 pb-28 space-y-8">
      {/* Header and tabs on a solid panel, so the background art never runs through the labels */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/90 backdrop-blur-md px-4 pt-5 sm:px-6 shadow-2xs">
      <header className="space-y-1 pb-4">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">Admin</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Schedule sessions, manage players and look up the rules.
        </p>
      </header>

      {/* Tabs */}
      <div role="tablist" className="-mx-4 sm:-mx-6 px-2 sm:px-4 flex gap-1 border-t border-slate-100 dark:border-slate-800 text-sm overflow-x-auto scrollbar-none whitespace-nowrap">
        {([
          {
            id: "sessions",
            label: "Sessions",
            count: sessions.filter((s) => s.status === "active" || s.status === "scheduled").length,
            icon: Calendar,
          },
          { id: "venues", label: "Venues", count: venues.filter((v) => v.is_active !== false).length, icon: MapPin },
          { id: "players", label: "Players", count: employees.filter((e) => e.is_active !== false).length, icon: Users },
          { id: "guide", label: "Rules & guide", count: null, icon: BookOpen },
          { id: "activity", label: "Activity", count: null, icon: History },
        ] as const).map(({ id, label, count, icon: Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={activeTab === id}
            onClick={() => setActiveTab(id)}
            className={`px-4 py-3 font-semibold border-b-2 transition-colors flex items-center gap-2 cursor-pointer focus-visible:outline-2 focus-visible:outline-emerald-500 ${
              activeTab === id
                ? "border-emerald-500 text-slate-900 dark:text-slate-100"
                : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            <Icon className="h-4 w-4" />
            <span>{label}</span>
            {count !== null && count > 0 && (
              <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-400">
                {count}
              </span>
            )}
          </button>
        ))}
      </div>
      </div>

      {/* Action Notification */}
      {actionMessage &&
        (/^(error|export failed)\b/i.test(actionMessage) ? (
          <div role="alert" className="rounded-lg border border-rose-500/30 bg-rose-50 dark:bg-rose-950/40 px-3 py-2.5 text-sm text-rose-700 dark:text-rose-300 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-500 dark:text-rose-400" aria-hidden />
            <span>{actionMessage.replace(/^error:\s*/i, "")}</span>
          </div>
        ) : (
          <div role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-2.5 text-sm text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
            <Check className="h-4 w-4 shrink-0 text-emerald-500 dark:text-emerald-400" aria-hidden />
            <span>{actionMessage}</span>
          </div>
        ))}

      {/* Tab 1: Sessions & Rented Courts */}
      {activeTab === "sessions" && (
        <div className="space-y-6">
          {/* Active Session & Court Arena Section */}
          {activeSession ? (
            <Card className="border-emerald-500/50 bg-white dark:bg-slate-900/80 p-5 sm:p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                <div className="space-y-2 min-w-0">
                  <p className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                    <span className="relative flex h-2 w-2">
                      <span className="absolute inline-flex h-full w-full animate-ping motion-reduce:animate-none rounded-full bg-emerald-400 opacity-75"></span>
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500"></span>
                    </span>
                    Live now, until {formatPHTTime(activeSession.end_time)}
                  </p>
                  <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                    {activeSession.title}
                  </h2>
                  <SessionRuleChips description={activeSession.description} />
                  <SessionEventDetailsDisplay description={activeSession.description} variant="compact" />
                </div>

                {/* Everything live (queue, courts, scoring, ending) happens in the console */}
                <Link
                  href={`/sessions/${activeSession.id}`}
                  className="inline-flex items-center justify-center gap-2 px-5 h-12 rounded-xl bg-volt hover:bg-volt-hover text-slate-950 text-sm font-bold transition-colors w-full sm:w-auto shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500"
                >
                  Run session
                  <ExternalLink className="h-4 w-4" />
                </Link>
              </div>

              <dl className="grid grid-cols-3 gap-3 border-t border-slate-200 dark:border-slate-800 pt-4">
                <LiveStat value={courts.filter((c) => c.status === "occupied").length} label="courts in play" />
                <LiveStat value={courts.filter((c) => c.status === "available").length} label="courts open" />
                <LiveStat value={courts.filter((c) => c.status === "maintenance" || c.status === "reserved").length} label="closed" />
              </dl>

              {/* Court setup: rarely needed mid-session, so collapsed by default */}
              <details className="group space-y-3">
                <summary className="flex items-center justify-between cursor-pointer list-none select-none text-sm font-semibold text-slate-700 dark:text-slate-300">
                  <span className="flex items-center gap-1.5">
                    <Activity className="h-4 w-4 text-emerald-500" />
                    Courts and umpires ({courts.length} courts)
                  </span>
                  <span className="text-xs font-medium text-slate-500 group-open:hidden">Show</span>
                  <span className="text-xs font-medium text-slate-500 hidden group-open:inline">Hide</span>
                </summary>
              <div className="space-y-3 pt-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    Close a court or assign an umpire. Start games from the session page.
                  </p>

                  {/* Safe Quick Scale Buttons */}
                  <div className="flex items-center gap-1 font-mono text-xs">
                    <span className="text-slate-500 dark:text-slate-400 text-[11px] mr-1">Courts:</span>
                    {[2, 3, 4, 5, 6].map((num) => (
                      <button
                        key={num}
                        type="button"
                        disabled={isScalingCourts}
                        onClick={() => handleCourtScale(num)}
                        className={`rounded px-2.5 py-0.5 border text-xs font-bold transition-all shadow-2xs cursor-pointer ${
                          courts.length === num
                            ? "border-emerald-500 bg-emerald-500 text-slate-950 font-black shadow-xs"
                            : "border-slate-300 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800"
                        } disabled:opacity-50`}
                      >
                        {num}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {courts.map((court) => (
                    <Card key={court.id} className="border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 space-y-3 shadow-sm">
                      <div className="flex items-center justify-between">
                        <div>
                          <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">{court.name}</h4>
                          <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">{court.surface}</p>
                        </div>
                        <CourtStatusIndicator status={court.status} />
                      </div>

                      {/* Status Override ("occupied" is set only by starting a game) */}
                      <div className="grid grid-cols-3 gap-1 font-mono text-[11px]">
                        {(["available", "maintenance", "reserved"] as CourtStatus[]).map((st) => (
                          <button
                            key={st}
                            type="button"
                            disabled={court.status === "occupied"}
                            title={court.status === "occupied" ? "A game is in progress on this court" : undefined}
                            onClick={() => handleToggleStatus(court.id, st)}
                            className={`rounded py-1 px-1 uppercase font-semibold border text-center transition-all disabled:opacity-40 disabled:cursor-not-allowed ${
                              court.status === st
                                ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-500/60 font-bold shadow-2xs"
                                : "border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/40 hover:bg-slate-100 dark:hover:bg-slate-800/60"
                            }`}
                          >
                            {st === "available" ? "open" : st}
                          </button>
                        ))}
                      </div>

                      {/* Sports Staff Monitor Assignment */}
                      <div className="pt-2 border-t border-slate-200 dark:border-slate-800/80 space-y-1">
                        <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
                          <span>UMPIRE:</span>
                          <a
                            href={`/courts/${court.id}/monitor`}
                            className="text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline"
                          >
                            Open umpire view →
                          </a>
                        </div>
                        <select
                          defaultValue={court.assignedStaffId || ""}
                          onChange={async (e) => {
                            const staffId = e.target.value || null;
                            await assignStaffToCourt(court.id, staffId);
                            showNotice(staffId ? `Umpire assigned to ${court.name}` : `No umpire on ${court.name}`);
                          }}
                          className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-2.5 py-1 text-xs text-slate-800 dark:text-slate-200 focus:border-emerald-500 focus:outline-none font-mono"
                        >
                          <option value="">No umpire</option>
                          {employees
                            .filter((e) => e.role === "admin" || e.role === "player")
                            .map((emp) => (
                              <option key={emp.id} value={emp.id}>
                                {emp.full_name || emp.display_name}
                              </option>
                            ))}
                        </select>
                      </div>
                    </Card>
                  ))}
                </div>
              </div>
              </details>
            </Card>
          ) : null}

          {/* First-time admin orientation strip (quiet, dismissible, 1 row) */}
          {showOnboardingStrip && !activeSession && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <ol className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-5 text-xs text-slate-600 dark:text-slate-300">
                <li className="flex items-center gap-2">
                  <span className="h-5 w-5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-mono font-bold text-[11px] flex items-center justify-center shrink-0">
                    1
                  </span>
                  <span>
                    <strong className="font-semibold text-slate-900 dark:text-slate-100">Schedule</strong> a session so players can say they&apos;re going
                  </span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="h-5 w-5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-mono font-bold text-[11px] flex items-center justify-center shrink-0">
                    2
                  </span>
                  <span>
                    Tap <strong className="font-semibold text-slate-900 dark:text-slate-100">Start</strong> on game day and tick who arrived
                  </span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="h-5 w-5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-mono font-bold text-[11px] flex items-center justify-center shrink-0">
                    3
                  </span>
                  <span>
                    Run courts &amp; scores on <strong className="font-semibold text-slate-900 dark:text-slate-100">the session page</strong>
                  </span>
                </li>
              </ol>
              <button
                type="button"
                onClick={dismissOnboardingStrip}
                aria-label="Dismiss quick guide"
                className="self-end sm:self-center inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
              >
                <span>Got it</span>
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Upcoming sessions header */}
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
                Upcoming sessions
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Players tap I&apos;m going ahead of time. Start a session when you&apos;re at the courts.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSessionFormError(null);
                setSessionModal({ mode: "create", session: null });
              }}
              className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs font-bold shadow-xs transition-all active:scale-[0.98] cursor-pointer shrink-0"
            >
              <Plus className="h-4 w-4" />
              New session
            </button>
          </div>

          {/* Session lists: upcoming first, past folded away */}
          {(() => {
            const upcoming = sessions
              .filter((s) => s.status === "scheduled")
              .sort((a, b) => a.start_time.localeCompare(b.start_time));
            const past = sessions
              .filter((s) => s.status === "completed" || s.status === "cancelled")
              .sort((a, b) => b.start_time.localeCompare(a.start_time));

            return (
              <>
                {upcoming.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center space-y-3">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      No upcoming sessions yet
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                      Schedule your next open play so players can say they&apos;re going and see the venue, dress code and fee.
                    </p>
                    <div className="pt-1 flex items-center justify-center gap-2">
                      <Button
                        variant="volt"
                        size="sm"
                        onClick={() => {
                          setSessionFormError(null);
                          setSessionModal({ mode: "create", session: null });
                        }}
                        className="font-bold h-9 px-4 cursor-pointer"
                      >
                        <Plus className="h-4 w-4 mr-1" />
                        Schedule a session
                      </Button>
                      {lastSession && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setSessionFormError(null);
                            setSessionModal({ mode: "create", session: lastSession });
                          }}
                          className="h-9 px-3 cursor-pointer"
                        >
                          <Copy className="h-3.5 w-3.5 mr-1.5" />
                          Repeat last
                        </Button>
                      )}
                    </div>
                  </div>
                ) : (
                  <ul className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60">
                    {upcoming.map((s) => {
                      // Start stands out only on the session's day (or if it's overdue);
                      // on other days it's a quiet button, so it isn't mistaken for the next step.
                      const startsOn = getPHTTodayString(new Date(s.start_time));
                      const isStartDay = startsOn <= getPHTTodayString();
                      return (
                      <SessionRow key={s.id} session={s} venues={venues} rsvpCount={rsvpCounts[s.id]}>
                        <Button
                          variant={isStartDay ? "volt" : "outline"}
                          size="sm"
                          onClick={() => handleStartSession(s)}
                          title={isStartDay ? "Start the session" : `This session is on ${formatPHTDate(s.start_time)}. You can still start it early.`}
                          className={`h-9 px-4 cursor-pointer ${isStartDay ? "font-bold" : "font-semibold"}`}
                        >
                          Start
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setSessionFormError(null);
                            setSessionModal({ mode: "edit", session: s });
                          }}
                          className="h-9 cursor-pointer"
                        >
                          <Edit3 className="h-3.5 w-3.5 mr-1" />
                          Edit
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setSessionFormError(null);
                            setSessionModal({ mode: "create", session: s });
                          }}
                          title={`Duplicate "${s.title}"`}
                          aria-label={`Duplicate ${s.title}`}
                          className="h-9 px-2.5 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                        >
                          <Copy className="h-3.5 w-3.5 mr-1" />
                          Duplicate
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleCancelSession(s)}
                          className="h-9 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                          aria-label={`Cancel ${s.title}`}
                        >
                          Cancel
                        </Button>
                      </SessionRow>
                      );
                    })}
                  </ul>
                )}

                {past.length > 0 && (
                  <details className="group rounded-xl border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/70 backdrop-blur-sm overflow-hidden">
                    <summary className="flex items-center justify-between cursor-pointer list-none select-none px-4 py-3 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                      <span>
                        Past sessions{" "}
                        <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          ({past.length})
                        </span>
                      </span>
                      <span className="text-xs font-medium text-slate-500 group-open:hidden">Show</span>
                      <span className="text-xs font-medium text-slate-500 hidden group-open:inline">Hide</span>
                    </summary>
                    <ul className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60">
                      {past.map((s) => (
                        <SessionRow key={s.id} session={s} venues={venues} muted>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setSessionFormError(null);
                              setSessionModal({ mode: "create", session: s });
                            }}
                            title={`Repeat "${s.title}"`}
                            className="h-9 text-xs text-slate-600 dark:text-slate-300 cursor-pointer"
                          >
                            <Copy className="h-3.5 w-3.5 mr-1" />
                            Repeat
                          </Button>
                          {s.status === "completed" ? (
                            <Link
                              href={`/sessions/${s.id}`}
                              className="inline-flex h-9 items-center rounded-md border border-slate-300 dark:border-slate-700 px-3.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                            >
                              Results
                            </Link>
                          ) : (
                            <span className="text-xs text-slate-500 dark:text-slate-400 px-2">Cancelled</span>
                          )}
                        </SessionRow>
                      ))}
                    </ul>
                  </details>
                )}
              </>
            );
          })()}

          {/* Unified Create / Duplicate / Edit Session Modal */}
          {sessionModal && (
            <SessionFormModal
              key={`${sessionModal.mode}-${sessionModal.session?.id ?? "new"}`}
              mode={sessionModal.mode}
              isOpen={Boolean(sessionModal)}
              onClose={() => setSessionModal(null)}
              venues={venues}
              session={sessionModal.session}
              lastSession={lastSession}
              liveCourtNames={courts.map((c) => c.name)}
              isSubmitting={isSubmittingSession}
              errorMessage={sessionFormError}
              onSubmit={handleSessionModalSubmit}
            />
          )}
        </div>
      )}

      {/* Tab 2: Player & Staff Directory */}
      {activeTab === "venues" && (
        <AdminVenuesSection venues={venues} onVenuesChange={setVenues} />
      )}

      {activeTab === "players" && (
        <>
          {/* Fast Add Modal */}
          <Modal
            isOpen={isAddingPlayer}
            onClose={() => setIsAddingPlayer(false)}
          >
            <Card className="w-full max-w-md border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl cursor-default">
                <CardHeader className="border-b border-slate-200 dark:border-slate-800 pb-4">
                  <CardTitle className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <UserPlus className="h-5 w-5 text-emerald-500 dark:text-emerald-400" />
                    Add employee
                  </CardTitle>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    For DCTECH employees who aren&apos;t in the app yet. Add guests from inside a casual session.
                  </p>
                </CardHeader>
                <CardContent className="pt-5 space-y-4">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!walkInName) return;
                      const res = await createWalkInPlayer({
                        fullName: walkInName,
                        email: walkInEmail.trim() ? walkInEmail.trim() : undefined,
                        isGuest: false,
                        skillRating: walkInRating,
                      });
                      if (res?.error) {
                        showNotice(`Error: ${res.error}`);
                      } else {
                        showNotice(`Added employee "${walkInName}"!`);
                        setIsAddingPlayer(false);
                        setWalkInName("");
                        setWalkInEmail("");
                      }
                    }}
                    className="space-y-4"
                  >
                    <div className="space-y-1.5">
                      <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Full name</label>
                      <input
                        type="text"
                        required
                        value={walkInName}
                        onChange={(e) => setWalkInName(e.target.value)}
                        placeholder="e.g. Michael Chen"
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-slate-700 dark:text-slate-300">Starting skill level</label>
                      <select
                        value={walkInRating}
                        onChange={(e) => setWalkInRating(parseFloat(e.target.value))}
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none font-mono font-medium"
                      >
                        <option value="2.0">★☆☆☆☆☆ Beginner (2.0)</option>
                        <option value="2.5">★★☆☆☆☆ Adv. Beginner (2.5)</option>
                        <option value="3.0">★★★☆☆☆ Intermediate (3.0)</option>
                        <option value="3.5">★★★★☆☆ Adv. Intermediate (3.5)</option>
                        <option value="4.0">★★★★★☆ Advanced (4.0)</option>
                        <option value="4.5">★★★★★★ Expert (4.5+)</option>
                      </select>
                    </div>

                    <div className="space-y-1.5 rounded-xl border border-emerald-500/20 bg-emerald-50/50 dark:bg-emerald-950/20 p-3">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                          DCTECH work email
                        </label>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 font-normal">
                          Optional (needed to sign in)
                        </span>
                      </div>
                      <input
                        type="email"
                        value={walkInEmail}
                        onChange={(e) => setWalkInEmail(e.target.value)}
                        placeholder="e.g. michael.chen@dctechmicro.com"
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:border-emerald-500 focus:outline-none font-mono"
                      />
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight">
                        They&apos;ll sign in with this email and keep their games and rating.
                      </p>
                    </div>

                    <div className="pt-2 flex items-center justify-end gap-3">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setIsAddingPlayer(false);
                          setWalkInEmail("");
                        }}
                      >
                        Cancel
                      </Button>
                      <Button type="submit" variant="volt" size="sm" className="font-bold text-xs">
                        Add employee
                      </Button>
                    </div>
                  </form>
                </CardContent>
              </Card>
          </Modal>

          {/* Edit Player Details Modal */}
          <Modal
            isOpen={Boolean(editingPlayer)}
            onClose={() => {
              setEditingPlayer(null);
              setEditPlayerName("");
              setEditPlayerEmail("");
            }}
          >
            {editingPlayer && (
              <Card className="w-full max-w-md border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl cursor-default">
                <CardHeader className="border-b border-slate-200 dark:border-slate-800 pb-4">
                  <CardTitle className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <Pencil className="h-5 w-5 text-emerald-500 dark:text-emerald-400" />
                    Edit player
                  </CardTitle>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Change their name or the email they sign in with.
                  </p>
                </CardHeader>
                <CardContent className="pt-5 space-y-4">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!editPlayerName.trim() || !editPlayerEmail.trim()) return;
                      setIsUpdatingPlayer(true);
                      const res = await updatePlayerDetails(
                        editingPlayer.id,
                        editPlayerName.trim(),
                        editPlayerEmail.trim()
                      );
                      setIsUpdatingPlayer(false);
                      // A partial save still returns what was stored, so the row stays true.
                      const saved = res.player;
                      if (saved) {
                        setEmployees((prev) =>
                          prev.map((emp) => (emp.id === editingPlayer.id ? { ...emp, ...saved } : emp))
                        );
                      }
                      if (res?.error) {
                        showNotice(`Error: ${res.error}`);
                      } else {
                        showNotice(`Updated player profile for "${editPlayerName.trim()}"!`);
                        setEditingPlayer(null);
                        setEditPlayerName("");
                        setEditPlayerEmail("");
                        router.refresh();
                      }
                    }}
                    className="space-y-4"
                  >
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        Full name
                      </label>
                      <input
                        type="text"
                        required
                        value={editPlayerName}
                        onChange={(e) => setEditPlayerName(e.target.value)}
                        placeholder="e.g. Michael Chen"
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1.5 rounded-xl border border-emerald-500/20 bg-emerald-50/50 dark:bg-emerald-950/20 p-3">
                      <label className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                        Company email
                      </label>
                      <input
                        type="email"
                        required
                        value={editPlayerEmail}
                        onChange={(e) => setEditPlayerEmail(e.target.value)}
                        placeholder="e.g. michael.chen@dctechmicro.com"
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:border-emerald-500 focus:outline-none font-mono"
                      />
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight">
                        Changing this changes what they sign in with. If someone else has been using this account, also use Reset password.
                      </p>
                    </div>

                    <div className="pt-2 flex items-center justify-end gap-3">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={isUpdatingPlayer}
                        onClick={() => {
                          setEditingPlayer(null);
                          setEditPlayerName("");
                          setEditPlayerEmail("");
                        }}
                      >
                        Cancel
                      </Button>
                      <Button
                        type="submit"
                        variant="volt"
                        size="sm"
                        disabled={isUpdatingPlayer}
                        className="font-bold text-xs"
                      >
                        {isUpdatingPlayer ? "Saving..." : "Save changes"}
                      </Button>
                    </div>
                  </form>
                </CardContent>
              </Card>
            )}
          </Modal>

          {/* Change rating (System Admin) */}
          <Modal isOpen={Boolean(ratingTarget)} onClose={() => !isSavingRating && setRatingTarget(null)}>
            {ratingTarget && (
              <Card className="w-full max-w-sm border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl cursor-default p-5 space-y-4">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    Change {ratingTarget.full_name || ratingTarget.display_name || "player"}&apos;s rating
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Now {formatRating(ratingTarget.skill_rating)} ({ratingLevel(ratingTarget.skill_rating)}). Saved to their history as an admin edit.
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {RATING_PRESETS.map((preset) => {
                    const on = Number(ratingDraft) === preset.rating;
                    return (
                      <button
                        key={preset.rating}
                        type="button"
                        aria-pressed={on}
                        onClick={() => setRatingDraft(preset.rating.toFixed(2))}
                        className={`flex items-center justify-between rounded-lg border px-2.5 py-2 text-xs cursor-pointer ${
                          on
                            ? "border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
                            : "border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                        }`}
                      >
                        <span>{preset.label}</span>
                        <span className="font-mono font-semibold">{preset.rating.toFixed(1)}</span>
                      </button>
                    );
                  })}
                </div>
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Exact rating ({RATING_RULES.min.toFixed(2)} to {RATING_RULES.max.toFixed(2)})
                  </span>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.05"
                    min={RATING_RULES.min}
                    max={RATING_RULES.max}
                    value={ratingDraft}
                    onChange={(e) => setRatingDraft(e.target.value)}
                    className="h-10 w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 font-mono text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                  />
                </label>
                {ratingError && (
                  <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">{ratingError}</p>
                )}
                <div className="flex justify-end gap-2 pt-1">
                  <Button type="button" variant="ghost" size="sm" disabled={isSavingRating} onClick={() => setRatingTarget(null)} className="text-xs cursor-pointer">
                    Cancel
                  </Button>
                  <Button type="button" variant="volt" size="sm" loading={isSavingRating} disabled={isSavingRating} onClick={saveRating} className="text-xs font-bold cursor-pointer">
                    Save rating
                  </Button>
                </div>
              </Card>
            )}
          </Modal>

          <PlayerDirectory
            players={employees}
            viewerIsSystemAdmin={viewerIsSystemAdmin}
            headerActions={
              <>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={isExportingRoster}
                  onClick={handleExportRoster}
                  className="font-semibold text-xs cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5 mr-1 text-emerald-500" aria-hidden />
                  {isExportingRoster ? "Exporting…" : "Export to Excel"}
                </Button>
                <Button variant="volt" size="sm" onClick={() => setIsAddingPlayer(true)} className="font-bold text-xs cursor-pointer">
                  <UserPlus className="h-3.5 w-3.5 mr-1" aria-hidden />
                  Add employee
                </Button>
              </>
            }
            actions={{
              onToggleActive: toggleActive,
              onChangeRole: (p, role) => handleRoleChange(p.id, role),
              onChangeRating: (p) => {
                setRatingTarget(p);
                setRatingDraft(Number(p.skill_rating ?? RATING_RULES.start).toFixed(2));
                setRatingError(null);
              },
              onEdit: (p) => {
                setEditingPlayer(p);
                setEditPlayerName(p.full_name || p.display_name || "");
                setEditPlayerEmail(p.email || "");
              },
              onResetPassword: handleResetPassword,
              onViewPhoto: (p) =>
                p.avatar_url &&
                setPhotoTarget({ id: p.id, name: p.full_name || p.display_name || "Player", avatarUrl: p.avatar_url }),
            }}
          />
        </>
      )}

      {/* Tab 3: Operations & Referee Guide */}
      {activeTab === "activity" && (
        <AdminAuditView
          sessions={sessions}
          names={Object.fromEntries(employees.map((e) => [e.id, e.full_name || e.display_name || "A player"]))}
        />
      )}

      {activeTab === "guide" && <AdminRulesGuide />}

      {/* Player photo: view full size; only the System Admin can remove it */}
      <PlayerPhotoViewer
        target={photoTarget}
        canRemove={viewerIsSystemAdmin}
        onClose={() => setPhotoTarget(null)}
        onRemoved={(id) => {
          setEmployees((prev) => prev.map((e) => (e.id === id ? { ...e, avatar_url: null } : e)));
          showNotice("Photo removed.");
        }}
      />

      {/* Custom Confirmation Modal */}
      <Modal
        isOpen={Boolean(confirmModal?.isOpen)}
        onClose={() => setConfirmModal(null)}
      >
        {confirmModal?.isOpen && (
          <Card className="w-full max-w-md border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl cursor-default p-5 space-y-4">
            <div className="flex items-center gap-3">
              <div
                className={`p-2.5 rounded-xl ${
                  confirmModal.isDestructive
                    ? "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                    : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                }`}
              >
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {confirmModal.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                  Please confirm
                </p>
              </div>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 font-mono leading-relaxed">
              {confirmModal.message}
            </p>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setConfirmModal(null)}
                className="text-xs font-mono cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant={confirmModal.isDestructive ? "destructive" : "volt"}
                size="sm"
                disabled={isConfirmModalSubmitting}
                loading={isConfirmModalSubmitting}
                onClick={async () => {
                  if (isConfirmModalSubmitting) return;
                  setIsConfirmModalSubmitting(true);
                  try {
                    const act = confirmModal.action;
                    await act();
                    setConfirmModal(null);
                  } finally {
                    setIsConfirmModalSubmitting(false);
                  }
                }}
                className="text-xs font-mono font-bold cursor-pointer"
              >
                {confirmModal.confirmLabel || "Confirm"}
              </Button>
            </div>
          </Card>
        )}
      </Modal>
    </div>
  );
}

function LiveStat({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex flex-col-reverse">
      <dt className="text-xs text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">{value}</dd>
    </div>
  );
}

