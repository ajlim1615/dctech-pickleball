"use client";

import { useState, useEffect, useTransition, useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ShieldCheck,
  Play,
  Plus,
  Minus,
  RotateCcw,
  Timer,
  Trophy,
  ArrowLeft,
  Volume2,
  BellRing,
  CheckCircle2,
  Zap,
} from "@/components/ui/icons";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { createClient } from "@/lib/supabase/client";
import { CourtStatusIndicator } from "@/components/layout/CourtStatusIndicator";
import { finalizeMatch, updateMatchScore, createMatch } from "@/features/matches/api/matchActions";
import { FinishGameDialog } from "./FinishGameDialog";
import { extractTeamPlayers } from "@/features/courts/utils/courtRules";
import { FINISH_EARLY_ENABLED } from "@/features/matches/utils/featureFlags";
import { ScoreInput } from "./ScoreInput";
import { callNextUp } from "@/features/queue/api/queueActions";
import {
  describeRule,
  getWinner,
  resultOnlyScore,
  type ScoringRule,
  type ScoringTeam,
} from "@/features/matches/utils/scoring";
import type { ActiveCourtView, Profile, CourtStatus, MatchFormat } from "@/types";

interface StaffCourtMonitorProps {
  courtId: string;
  courtName?: string;
  court?: ActiveCourtView | null;
  employees?: Profile[];
  sessionId?: string;
  /** Session scoring rule. */
  targetPoints?: number;
  winByTwo?: boolean;
  /** false: win/loss-only session, the umpire just picks the winning team. */
  trackScores?: boolean;
}

export function StaffCourtMonitor({
  courtId,
  courtName: loadedCourtName = `Court`,
  court,
  employees = [],
  sessionId,
  targetPoints = 11,
  winByTwo,
  trackScores = true,
}: StaffCourtMonitorProps) {
  const router = useRouter();
  // While a session is live the court row carries its session name, so a rename on the
  // session page reaches an umpire screen that is already open.
  const [renamedTo, setRenamedTo] = useState<string | null>(null);
  const courtName = renamedTo ?? loadedCourtName;
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`court_name:${courtId}:${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "courts", filter: `id=eq.${courtId}` },
        (payload) => {
          const name = (payload.new as { name?: string }).name;
          if (sessionId && name) setRenamedTo(name.replace(/\s*\(Rented Court\)/i, ""));
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [courtId, sessionId]);
  const [isPending, startTransition] = useTransition();
  // Deactivated accounts can't play, so the player pickers leave them out.
  const activeEmployees = employees.filter((e) => e.is_active !== false);

  const currentMatch = court?.current_match;
  const isCurrentlyInPlay = Boolean(currentMatch && currentMatch.status === "in_progress");

  // Player Names (stable slot order across live replacements)
  const initialTeamA = useMemo(() => {
    return (
      extractTeamPlayers(currentMatch?.players, "team_a")
        .map((p) => p.full_name || p.display_name || "Player")
        .join(" & ") || ""
    );
  }, [currentMatch?.players]);

  const initialTeamB = useMemo(() => {
    return (
      extractTeamPlayers(currentMatch?.players, "team_b")
        .map((p) => p.full_name || p.display_name || "Player")
        .join(" & ") || ""
    );
  }, [currentMatch?.players]);

  const [teamAName, setTeamAName] = useState(initialTeamA || "Team 1");
  const [teamBName, setTeamBName] = useState(initialTeamB || "Team 2");

  // New Match Setup State (if court is waiting)
  const [format, setFormat] = useState<MatchFormat>("doubles");
  const [selectedP1, setSelectedP1] = useState<string>("");
  const [selectedP2, setSelectedP2] = useState<string>("");
  const [selectedP3, setSelectedP3] = useState<string>("");
  const [selectedP4, setSelectedP4] = useState<string>("");

  // Live Score State
  const [scoreA, setScoreA] = useState<number>(currentMatch?.team_a_score || 0);
  const [scoreB, setScoreB] = useState<number>(currentMatch?.team_b_score || 0);
  const [servingTeam, setServingTeam] = useState<"A" | "B">("A");
  const [serverNumber, setServerNumber] = useState<1 | 2>(2);
  const [completed, setCompleted] = useState<boolean>(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Active match ID
  const [activeMatchId, setActiveMatchId] = useState<string | null>(currentMatch?.id || null);

  // Follow matches started elsewhere (Start / Send to Court on another screen).
  const [syncedMatchId, setSyncedMatchId] = useState<string | null>(currentMatch?.id || null);
  if (currentMatch?.id && currentMatch.status === "in_progress" && currentMatch.id !== syncedMatchId) {
    setSyncedMatchId(currentMatch.id);
    setActiveMatchId(currentMatch.id);
    setScoreA(currentMatch.team_a_score || 0);
    setScoreB(currentMatch.team_b_score || 0);
  }

  const rule: ScoringRule = { targetPoints, winByTwo: winByTwo ?? targetPoints !== 6, trackScores };
  const backHref = sessionId ? `/sessions/${sessionId}` : "/";

  // Standard Pickleball Call String (e.g. "0 - 0 - 2")
  const servingScore = servingTeam === "A" ? scoreA : scoreB;
  const receivingScore = servingTeam === "A" ? scoreB : scoreA;
  const pickleballCall = `${servingScore} - ${receivingScore} - ${serverNumber}`;

  // Victory condition follows the session rule (win by 2, or first to target)
  const winningTeam = getWinner(scoreA, scoreB, rule);
  const isGameWon = winningTeam !== null;
  const winningTeamName = winningTeam === "A" ? teamAName : winningTeam === "B" ? teamBName : null;

  const [showManualSetup, setShowManualSetup] = useState(false);
  const [showFinalizeConfirm, setShowFinalizeConfirm] = useState(false);
  const [showFinishEarly, setShowFinishEarly] = useState(false);

  // Notice helper
  function showNotice(msg: string) {
    setStatusNotice(msg);
    setTimeout(() => setStatusNotice(null), 3000);
  }

  function handlePointForTeam(team: "A" | "B") {
    if (isGameWon) return;

    if (servingTeam !== team) {
      setServingTeam(team);
      setServerNumber(1);
    }

    if (team === "A") {
      const next = scoreA + 1;
      setScoreA(next);
      if (activeMatchId) updateMatchScore(activeMatchId, next, scoreB);
      if (getWinner(next, scoreB, rule) === "A") {
        showNotice(`🎉 Match Won by ${teamAName}! (${next} – ${scoreB})`);
      }
    } else {
      const next = scoreB + 1;
      setScoreB(next);
      if (activeMatchId) updateMatchScore(activeMatchId, scoreA, next);
      if (getWinner(scoreA, next, rule) === "B") {
        showNotice(`🎉 Match Won by ${teamBName}! (${next} – ${scoreA})`);
      }
    }

    if (typeof window !== "undefined" && "vibrate" in navigator) {
      try {
        navigator.vibrate(40);
      } catch {}
    }
  }

  function handleToggleServerNumber() {
    setServerNumber((prev) => (prev === 1 ? 2 : 1));
  }

  function handleSetServingTeam(team: "A" | "B") {
    setServingTeam(team);
    setServerNumber(1);
  }

  function handleSideOut() {
    if (serverNumber === 1) {
      setServerNumber(2);
      showNotice(`Server 2 now serving for Team ${servingTeam}`);
    } else {
      const nextTeam = servingTeam === "A" ? "B" : "A";
      setServerNumber(1);
      setServingTeam(nextTeam);
      showNotice(`Side out. Now serving: Team ${nextTeam} (Server #1)`);
    }

    if (typeof window !== "undefined" && "vibrate" in navigator) {
      try {
        navigator.vibrate([50, 40, 50]);
      } catch {}
    }
  }

  async function handleStartManualMatch() {
    if (!sessionId) {
      alert("No session is live. Start one in Admin first.");
      return;
    }

    const teamAPlayers = format === "doubles" ? [selectedP1, selectedP2].filter(Boolean) : [selectedP1].filter(Boolean);
    const teamBPlayers = format === "doubles" ? [selectedP3, selectedP4].filter(Boolean) : [selectedP3].filter(Boolean);

    const required = format === "doubles" ? 2 : 1;
    if (teamAPlayers.length < required || teamBPlayers.length < required) {
      alert(`Choose every player for ${format === "doubles" ? "Doubles (2 per team)" : "Singles (1 per team)"}.`);
      return;
    }

    startTransition(async () => {
      const res = await createMatch({
        sessionId,
        courtId,
        format,
        teamAPlayerIds: teamAPlayers,
        teamBPlayerIds: teamBPlayers,
      });

      if (res?.error || !res.matchId) {
        alert(res?.error || "The game couldn't start");
      } else {
        setActiveMatchId(res.matchId);
        const nameA = employees.filter((e) => teamAPlayers.includes(e.id)).map((e) => e.full_name || e.display_name).join(" & ");
        const nameB = employees.filter((e) => teamBPlayers.includes(e.id)).map((e) => e.full_name || e.display_name).join(" & ");
        setTeamAName(nameA || "Team 1");
        setTeamBName(nameB || "Team 2");
        setScoreA(0);
        setScoreB(0);
        setServingTeam("A");
        setServerNumber(2);
        showNotice("Game started.");
        router.refresh();
      }
    });
  }

  async function handleCallNextFromQueue() {
    if (!sessionId || isPending) return;

    startTransition(async () => {
      const res = await callNextUp(sessionId, courtId, 4);
      if (res?.error) {
        showNotice(`Couldn't start the next game: ${res.error}`);
      } else {
        showNotice(`Next players sent to ${courtName}.`);
        setScoreA(0);
        setScoreB(0);
        setServerNumber(2);
        setServingTeam("A");
      }
    });
  }

  async function handleFinalizeGame() {
    if (isPending) return;
    setShowFinalizeConfirm(true);
  }

  /** Win/loss-only sessions: pick the winner, then confirm in the same dialog. */
  function handlePickWinner(team: ScoringTeam) {
    if (isPending) return;
    const final = resultOnlyScore(team);
    setScoreA(final.scoreA);
    setScoreB(final.scoreB);
    setShowFinalizeConfirm(true);
  }

  function cancelFinalize() {
    setShowFinalizeConfirm(false);
    if (!trackScores) {
      setScoreA(0);
      setScoreB(0);
    }
  }

  /** Finish game at any point: save the entered final score (or the picked winner in win/loss sessions). */
  async function handleFinishEarly(finalA: number, finalB: number, winner: ScoringTeam | null) {
    if (isPending || !activeMatchId) return;
    setShowFinishEarly(false);
    if (winner) {
      const saved = resultOnlyScore(winner);
      setScoreA(saved.scoreA);
      setScoreB(saved.scoreB);
    } else {
      setScoreA(finalA);
      setScoreB(finalB);
    }
    startTransition(async () => {
      const res = await finalizeMatch(activeMatchId, finalA, finalB, { finishEarly: true, winner });
      if (res?.error) {
        showNotice(res.error);
        return;
      }
      setCompleted(true);
      router.refresh();
    });
  }

  async function confirmFinalizeGame() {
    if (isPending) return;
    setShowFinalizeConfirm(false);
    startTransition(async () => {
      if (activeMatchId) {
        const res = await finalizeMatch(activeMatchId, scoreA, scoreB);
        if (res?.error) {
          showNotice(res.error);
          return;
        }
      }
      setCompleted(true);
      router.refresh();
    });
  }

  if (completed) {
    const winner = scoreA > scoreB ? teamAName : scoreB > scoreA ? teamBName : "TIE";
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <Card className="border-emerald-500/40 bg-white dark:bg-slate-900/90 text-center p-8 space-y-5 shadow-2xl backdrop-blur-md">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 shadow-xs">
            <Trophy className="h-8 w-8" />
          </div>
          <div className="space-y-1">
            <h2 className="text-2xl font-extrabold text-slate-900 dark:text-slate-100">
              Game saved
            </h2>
            <p className="text-sm font-mono text-emerald-700 dark:text-emerald-400 font-bold">
              {trackScores ? `${winner} won ${Math.max(scoreA, scoreB)}–${Math.min(scoreA, scoreB)}` : `${winner} won`}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Standings are up to date. Ranked games also update ratings.
            </p>
          </div>

          <div className="pt-4 flex justify-center gap-3 font-mono">
            <Button
              variant="volt"
              onClick={() => router.push(backHref)}
              className="font-bold text-xs"
            >
              Back to session
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setCompleted(false);
                setActiveMatchId(null);
                setScoreA(0);
                setScoreB(0);
                router.refresh();
              }}
              className="text-xs"
            >
              Umpire next game
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <>
    {showFinishEarly && (
      <FinishGameDialog
        rule={rule}
        initialA={scoreA}
        initialB={scoreB}
        teamALabel={teamAName}
        teamBLabel={teamBName}
        busy={isPending}
        onConfirm={handleFinishEarly}
        onClose={() => setShowFinishEarly(false)}
      />
    )}
    {/* Finalize Game Confirmation Modal */}
    <Modal
      isOpen={showFinalizeConfirm}
      onClose={cancelFinalize}
    >
      <div className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-5 shadow-2xl cursor-default">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-500/30 flex items-center justify-center text-emerald-700 dark:text-emerald-400 shrink-0">
                <Trophy className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                  Save this result?
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {trackScores ? (
                    <>
                      Final score: <span className="font-bold text-emerald-700 dark:text-emerald-400">{scoreA} – {scoreB}</span> for {courtName}?
                    </>
                  ) : (
                    <>
                      Record a win for <span className="font-bold text-emerald-700 dark:text-emerald-400">{winningTeamName}</span> on {courtName}?
                    </>
                  )}
                </p>
                <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                  This frees the court. Ranked games also update ratings.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={cancelFinalize}
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1"
            >
              <ArrowLeft className="h-4 w-4 rotate-[135deg]" />
            </button>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={cancelFinalize}
              disabled={isPending}
              className="inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
            >
              Keep playing
            </button>
            <button
              type="button"
              onClick={confirmFinalizeGame}
              disabled={isPending}
              className="inline-flex items-center justify-center rounded-lg bg-volt hover:bg-volt-hover text-slate-950 px-4 py-2 text-xs font-bold shadow-sm transition-colors disabled:opacity-50 gap-1.5 cursor-pointer"
            >
              <Trophy className="h-3.5 w-3.5" />
              {isPending ? "Saving…" : "Save result"}
            </button>
          </div>
      </div>
    </Modal>
    <div className="mx-auto max-w-4xl px-4 py-8 space-y-6">
      {/* Top Navigation */}
      <div className="flex items-center justify-between">
        <Link
          href={backHref}
          className="inline-flex items-center gap-1.5 text-sm text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to session
        </Link>

        <div className="flex items-center gap-2">
          {/* Scoring rule comes from the session settings */}
          <span className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 font-mono text-[11px] font-bold text-slate-600 dark:text-slate-300">
            {describeRule(rule)}
          </span>
          <Badge variant="default" className="text-xs font-mono">
            UMPIRE
          </Badge>
          <CourtStatusIndicator status={activeMatchId ? "occupied" : (court?.status || "available")} />
        </div>
      </div>

      {/* Notice Pill */}
      {statusNotice && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/40 p-3 text-xs text-emerald-700 dark:text-emerald-300 font-mono flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-500 dark:text-emerald-400" />
          <span>{statusNotice}</span>
        </div>
      )}

      {/* Header Banner */}
      <Card className="border-emerald-500/40 bg-white/90 dark:bg-slate-900/90 shadow-md backdrop-blur-md">
        <CardContent className="p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500 font-mono text-base font-bold text-slate-950 shadow-md">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100">{courtName}</h1>
                <Badge variant="default" className="text-[11px] font-mono">
                  ACTIVE
                </Badge>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                Umpire: <span className="text-emerald-700 dark:text-emerald-400 font-bold">{court?.assigned_staff?.full_name || "Not assigned"}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            {!activeMatchId && !isCurrentlyInPlay && (
              <Button
                variant="volt"
                size="sm"
                onClick={handleCallNextFromQueue}
                disabled={isPending}
                className="text-xs font-mono font-bold"
              >
                <BellRing className="h-3.5 w-3.5 mr-1" />
                Start next game
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* If No Live Match is Active: Auto-Call from Queue First */}
      {!activeMatchId && !isCurrentlyInPlay ? (
        <div className="space-y-4">
          <Card className="border-emerald-500/40 bg-emerald-50/40 dark:bg-emerald-950/20 p-6 space-y-4 shadow-sm text-center">
            <div className="space-y-1">
              <div className="mx-auto inline-flex items-center justify-center p-2 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 mb-1">
                <Zap className="h-6 w-6" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {courtName} is open
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
                Start a game with the next 4 players from the queue, or choose the players yourself.
              </p>
            </div>

            <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
              <Button
                type="button"
                variant="volt"
                size="lg"
                onClick={handleCallNextFromQueue}
                disabled={isPending}
                className="w-full sm:w-auto font-bold text-xs h-11 px-6 shadow-md shadow-emerald-500/10 font-mono"
              >
                <Zap className="h-4 w-4 mr-2" />
                {isPending ? "Starting…" : "Start next game from queue"}
              </Button>

              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={() => setShowManualSetup(!showManualSetup)}
                className="w-full sm:w-auto text-xs font-mono"
              >
                {showManualSetup ? "Hide player list" : "Choose players"}
              </Button>
            </div>
          </Card>

          {/* Optional Manual Setup for Custom Friendly/Exhibition Matches */}
          {showManualSetup && (
            <Card className="border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-6 space-y-4 shadow-sm">
              <div className="text-center space-y-1">
                <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Choose players
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Pick who plays on each team.
                </p>
              </div>

              {/* Format Toggle */}
              <div className="flex justify-center">
                <div className="flex rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 p-1 font-mono text-xs shadow-inner">
                  <button
                    type="button"
                    onClick={() => setFormat("doubles")}
                    className={`px-4 py-1.5 rounded-md font-bold transition-all ${
                      format === "doubles"
                        ? "bg-emerald-500 text-slate-950 shadow-sm"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                    }`}
                  >
                    Doubles (2v2)
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormat("singles")}
                    className={`px-4 py-1.5 rounded-md font-bold transition-all ${
                      format === "singles"
                        ? "bg-emerald-500 text-slate-950 shadow-sm"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                    }`}
                  >
                    Singles (1v1)
                  </button>
                </div>
              </div>

              {/* Player Selection Dropdowns */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div className="rounded-xl border border-emerald-500/30 bg-slate-50 dark:bg-slate-950/60 p-4 space-y-3">
                  <span className="text-xs font-mono font-bold text-emerald-700 dark:text-emerald-400 uppercase">
                    TEAM 1
                  </span>
                  <select
                    value={selectedP1}
                    onChange={(e) => setSelectedP1(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-800 dark:text-slate-200 focus:border-emerald-500 focus:outline-none font-mono"
                  >
                    <option value="">Player 1</option>
                    {activeEmployees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.full_name || e.display_name} ({e.skill_rating.toFixed(2)})
                      </option>
                    ))}
                  </select>

                  {format === "doubles" && (
                    <select
                      value={selectedP2}
                      onChange={(e) => setSelectedP2(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-800 dark:text-slate-200 focus:border-emerald-500 focus:outline-none font-mono"
                    >
                      <option value="">Player 2</option>
                      {activeEmployees.map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.full_name || e.display_name} ({e.skill_rating.toFixed(2)})
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="rounded-xl border border-sky-500/30 bg-slate-50 dark:bg-slate-950/60 p-4 space-y-3">
                  <span className="text-xs font-mono font-bold text-sky-600 dark:text-sky-400 uppercase">
                    TEAM 2
                  </span>
                  <select
                    value={selectedP3}
                    onChange={(e) => setSelectedP3(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-800 dark:text-slate-200 focus:border-emerald-500 focus:outline-none font-mono"
                  >
                    <option value="">Player 1</option>
                    {activeEmployees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.full_name || e.display_name} ({e.skill_rating.toFixed(2)})
                      </option>
                    ))}
                  </select>

                  {format === "doubles" && (
                    <select
                      value={selectedP4}
                      onChange={(e) => setSelectedP4(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-800 dark:text-slate-200 focus:border-emerald-500 focus:outline-none font-mono"
                    >
                      <option value="">Player 2</option>
                      {activeEmployees.map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.full_name || e.display_name} ({e.skill_rating.toFixed(2)})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              <Button
                type="button"
                variant="volt"
                size="lg"
                onClick={handleStartManualMatch}
                disabled={isPending}
                className="w-full font-bold text-xs h-11 shadow-md shadow-emerald-500/10"
              >
                <Play className="h-4 w-4 mr-2" />
                {isPending ? "Starting…" : "Start game"}
              </Button>
            </Card>
          )}
        </div>
      ) : !trackScores ? (
        /* Win/loss-only session: just pick the winner */
        <div className="space-y-4">
          <p className="text-center text-sm text-slate-600 dark:text-slate-300">
            Win/loss session. Tap the team that won; no score needed.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => handlePickWinner("A")}
              disabled={isPending}
              className="min-h-28 rounded-2xl border-2 border-emerald-500/50 bg-emerald-50 dark:bg-emerald-950/40 p-5 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/70 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50"
            >
              <span className="block text-xs font-mono font-bold uppercase tracking-wider">Team 1 won</span>
              <span className="block mt-1 text-lg font-extrabold">{teamAName}</span>
            </button>
            <button
              type="button"
              onClick={() => handlePickWinner("B")}
              disabled={isPending}
              className="min-h-28 rounded-2xl border-2 border-sky-500/50 bg-sky-50 dark:bg-sky-950/40 p-5 text-sky-700 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-950/70 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50"
            >
              <span className="block text-xs font-mono font-bold uppercase tracking-wider">Team 2 won</span>
              <span className="block mt-1 text-lg font-extrabold">{teamBName}</span>
            </button>
          </div>
        </div>
      ) : (
        /* Live Scoring Arena */
        <>
          {/* Victory Banner if Match Point / Win Threshold Reached */}
          {isGameWon && (
            <div className="rounded-2xl border-2 border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 p-5 text-center space-y-2 font-mono shadow-lg animate-pulse">
              <div className="flex items-center justify-center gap-2 text-base sm:text-lg font-black text-emerald-700 dark:text-emerald-300">
                <Trophy className="h-6 w-6 text-amber-500 animate-bounce" />
                GAME WON BY {winningTeamName?.toUpperCase()} ({Math.max(scoreA, scoreB)} – {Math.min(scoreA, scoreB)})!
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 font-sans">
                Game over ({describeRule(rule)}). Tap Save result below to record it and free the court.
              </p>
            </div>
          )}

          {/* Official Pickleball Announcer Box */}
          <div className="rounded-2xl border-2 border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-6 text-center space-y-2 font-mono shadow-sm">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-widest flex items-center justify-center gap-1.5">
              <Volume2 className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
              SCORE TO CALL
            </span>
            <div className="text-5xl sm:text-6xl font-black text-emerald-700 dark:text-emerald-400 tracking-tight">
              {pickleballCall}
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-400">
              Serving: <span className="text-emerald-700 dark:text-emerald-400 font-bold">Team {servingTeam}</span> • Server #{serverNumber}
            </div>
          </div>

          {/* Interactive Steppers */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            {/* Team 1 Box */}
            <Card
              className={`border-2 p-5 text-center space-y-4 shadow-sm ${
                servingTeam === "A"
                  ? "border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/20 ring-2 ring-emerald-500/30"
                  : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono font-bold text-emerald-700 dark:text-emerald-400 uppercase">
                  TEAM 1 {servingTeam === "A" ? "(SERVING)" : ""}
                </span>
                {servingTeam === "A" ? (
                  <button
                    type="button"
                    onClick={handleToggleServerNumber}
                    title="Switch between server 1 and 2"
                    className="cursor-pointer transition-transform hover:scale-105"
                  >
                    <Badge variant="default" className="text-[11px] font-mono">
                      SERVER #{serverNumber} ⇄
                    </Badge>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleSetServingTeam("A")}
                    className="text-[11px] font-mono text-slate-400 hover:text-emerald-700 hover:underline"
                  >
                    Set as serving
                  </button>
                )}
              </div>

              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                {teamAName}
              </div>

              {trackScores ? (
                <ScoreInput
                  value={scoreA}
                  label={teamAName}
                  onCommit={setScoreA}
                  disabled={isPending}
                  className="text-7xl font-black font-mono text-emerald-700 dark:text-emerald-400 py-1"
                />
              ) : (
                <div className="text-7xl font-black font-mono text-emerald-700 dark:text-emerald-400 py-1">
                  {scoreA}
                </div>
              )}

              <div className="pt-2 flex items-center justify-center gap-3">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => setScoreA((prev) => Math.max(0, prev - 1))}
                  className="h-12 w-12 rounded-xl text-lg font-bold"
                  title="Minus 1 point"
                >
                  <Minus className="h-5 w-5" />
                </Button>
                <Button
                  type="button"
                  variant="default"
                  size="icon"
                  onClick={() => handlePointForTeam("A")}
                  disabled={isGameWon}
                  className="bg-emerald-700 hover:bg-emerald-800 text-white h-12 w-12 rounded-xl text-lg font-bold shadow-md shadow-emerald-500/20 disabled:opacity-40 disabled:cursor-not-allowed"
                  title={isGameWon ? "Game over" : "Add 1 point"}
                >
                  <Plus className="h-6 w-6" />
                </Button>
              </div>
            </Card>

            {/* Team 2 Box */}
            <Card
              className={`border-2 p-5 text-center space-y-4 shadow-sm ${
                servingTeam === "B"
                  ? "border-sky-500 bg-sky-50/50 dark:bg-sky-950/20 ring-2 ring-sky-500/30"
                  : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono font-bold text-sky-600 dark:text-sky-400 uppercase">
                  TEAM 2 {servingTeam === "B" ? "(SERVING)" : ""}
                </span>
                {servingTeam === "B" ? (
                  <button
                    type="button"
                    onClick={handleToggleServerNumber}
                    title="Switch between server 1 and 2"
                    className="cursor-pointer transition-transform hover:scale-105"
                  >
                    <Badge variant="sky" className="text-[11px] font-mono">
                      SERVER #{serverNumber} ⇄
                    </Badge>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleSetServingTeam("B")}
                    className="text-[11px] font-mono text-slate-400 hover:text-sky-600 hover:underline"
                  >
                    Set as serving
                  </button>
                )}
              </div>

              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                {teamBName}
              </div>

              {trackScores ? (
                <ScoreInput
                  value={scoreB}
                  label={teamBName}
                  onCommit={setScoreB}
                  disabled={isPending}
                  className="text-7xl font-black font-mono text-sky-600 dark:text-sky-400 py-1"
                />
              ) : (
                <div className="text-7xl font-black font-mono text-sky-600 dark:text-sky-400 py-1">
                  {scoreB}
                </div>
              )}

              <div className="pt-2 flex items-center justify-center gap-3">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => setScoreB((prev) => Math.max(0, prev - 1))}
                  className="h-12 w-12 rounded-xl text-lg font-bold"
                  title="Minus 1 point"
                >
                  <Minus className="h-5 w-5" />
                </Button>
                <Button
                  type="button"
                  variant="default"
                  size="icon"
                  onClick={() => handlePointForTeam("B")}
                  disabled={isGameWon}
                  className="bg-sky-700 hover:bg-sky-800 text-white h-12 w-12 rounded-xl text-lg font-bold shadow-md shadow-emerald-500/20 disabled:opacity-40 disabled:cursor-not-allowed"
                  title={isGameWon ? "Game over" : "Add 1 point"}
                >
                  <Plus className="h-6 w-6" />
                </Button>
              </div>
            </Card>
          </div>

          {/* Action Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={handleSideOut}
              className="font-mono text-xs font-bold border-amber-500/40 text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 h-12"
            >
              <RotateCcw className="h-4 w-4 mr-2 shrink-0" />
              Next server / side out
            </Button>

            {FINISH_EARLY_ENABLED && (
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={() => setShowFinishEarly(true)}
                disabled={isPending}
                className="font-mono text-xs font-bold h-12 px-4 flex items-center justify-center gap-2 cursor-pointer"
              >
                Finish game
              </Button>
            )}
            <Button
              type="button"
              variant={isGameWon ? "volt" : "secondary"}
              size="lg"
              onClick={handleFinalizeGame}
              disabled={isPending || !isGameWon}
              className={`font-mono text-xs font-bold h-12 px-4 transition-all flex items-center justify-center gap-2 ${
                isGameWon
                  ? "bg-volt hover:bg-volt-hover text-slate-950 ring-4 ring-volt/30 font-black shadow-lg cursor-pointer"
                  : "opacity-50 cursor-not-allowed bg-slate-100 dark:bg-slate-800/80 text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-slate-700"
              }`}
            >
              <Trophy className={`h-4 w-4 shrink-0 ${isGameWon ? "text-slate-950" : "text-slate-400"}`} />
              <span className="truncate">
                {isPending
                  ? "Saving…"
                  : isGameWon
                  ? `Save result (${scoreA}–${scoreB})`
                  : `Playing ${describeRule(rule)}`}
              </span>
            </Button>
          </div>
        </>
      )}
    </div>
  </>
  );
}
