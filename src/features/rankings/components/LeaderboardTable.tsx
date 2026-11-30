"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Calendar, ChevronLeft, ChevronRight, Loader2, Search, Trophy } from "lucide-react";
import { Card } from "@/components/ui/card";
import { getPlayerMatchHistory } from "@/features/players/api/playerActions";
import {
  getLeaderboard,
  getMonthlyLeaderboard,
  type LeaderboardMode,
  type MonthlyChampionEntry,
  type RankedPlayer,
} from "../api/rankingActions";
import { ratingLevel } from "@/features/admin/utils/playerDirectory";
import { PlayerPhotoViewer, type PhotoTarget } from "@/features/players/components/PlayerPhotoViewer";
import { currentPhtMonthKey, formatMonthLabel, mergeSelectableMonths, monthRangePht } from "../utils/months";
import { podiumSlots } from "../utils/podium";
import { RankingsPodium } from "./RankingsPodium";
import { RankingsLadder, type SortField, type SortOrder } from "./RankingsLadder";
import { NewPlayersList } from "./NewPlayersList";
import { PlayerStatsModal } from "./PlayerStatsModal";
import { MonthlyChampionsStrip } from "./MonthlyChampionsStrip";
import { SharePodiumButton } from "./SharePodiumButton";

interface LeaderboardTableProps {
  initialRankings?: RankedPlayer[];
  initialView?: LeaderboardMode;
  initialMonth?: string;
  availableMonths?: string[];
  champions?: MonthlyChampionEntry[];
  currentUserId?: string | null;
  /** Only the System Admin can remove a player's photo from the photo viewer. */
  canRemovePhotos?: boolean;
}

const cacheKeyFor = (mode: LeaderboardMode, month: string) =>
  mode === "monthly" ? `monthly:${month}` : "all_time";

export function LeaderboardTable({
  initialRankings = [],
  initialView = "all_time",
  initialMonth,
  availableMonths,
  champions = [],
  currentUserId = null,
  canRemovePhotos = false,
}: LeaderboardTableProps) {
  const defaultMonth = initialMonth || availableMonths?.[0] || currentPhtMonthKey();

  const [view, setView] = useState<LeaderboardMode>(initialView);
  const [selectedMonth, setSelectedMonth] = useState<string>(defaultMonth);
  const [rankings, setRankings] = useState<RankedPlayer[]>(initialRankings);
  const [isLoadingView, setIsLoadingView] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const months = useMemo(
    () => mergeSelectableMonths(availableMonths ?? [], selectedMonth, currentPhtMonthKey()),
    [availableMonths, selectedMonth],
  );

  const [search, setSearch] = useState("");
  const [photoTarget, setPhotoTarget] = useState<PhotoTarget | null>(null);
  const [selectedPlayer, setSelectedPlayer] = useState<RankedPlayer | null>(null);
  const [playerMatches, setPlayerMatches] = useState<any[]>([]);
  const [isLoadingMatches, setIsLoadingMatches] = useState(false);
  const [sortField, setSortField] = useState<SortField>("rank");
  const [sortOrder, setSortOrder] = useState<SortOrder>("asc");

  const cacheRef = useRef<Map<string, RankedPlayer[]>>(
    new Map([[cacheKeyFor(initialView, defaultMonth), initialRankings]]),
  );
  const requestSeqRef = useRef(0);
  const matchReqSeqRef = useRef(0);
  const podiumRef = useRef<HTMLElement | null>(null);
  const viewRef = useRef(view);
  const selectedMonthRef = useRef(selectedMonth);
  viewRef.current = view;
  selectedMonthRef.current = selectedMonth;

  // Sync local state when Next.js navigation or router.refresh() delivers new SSR props.
  useEffect(() => {
    const key = cacheKeyFor(initialView, defaultMonth);
    cacheRef.current.set(key, initialRankings);
    setView(initialView);
    setSelectedMonth(defaultMonth);
    setRankings(initialRankings);
    setLoadError(null);
  }, [initialRankings, initialView, defaultMonth]);

  async function loadView(nextView: LeaderboardMode, nextMonth: string) {
    const seq = ++requestSeqRef.current;
    setView(nextView);
    setSelectedMonth(nextMonth);
    setSortField("rank");
    setSortOrder("asc");
    setLoadError(null);

    if (typeof window !== "undefined") {
      const nextUrl =
        nextView === "monthly"
          ? `/rankings?view=monthly&month=${encodeURIComponent(nextMonth)}`
          : "/rankings";
      window.history.replaceState(null, "", nextUrl);
    }

    const key = cacheKeyFor(nextView, nextMonth);
    const cached = cacheRef.current.get(key);
    if (cached) {
      setRankings(cached);
      setIsLoadingView(false);
      return;
    }

    setIsLoadingView(true);
    try {
      const data =
        nextView === "monthly"
          ? (await getMonthlyLeaderboard(nextMonth)).rankings
          : await getLeaderboard();
      cacheRef.current.set(key, data);
      if (requestSeqRef.current === seq) {
        setRankings(data);
      }
    } catch (err) {
      console.error("Failed to load rankings view:", err);
      if (requestSeqRef.current === seq) {
        setRankings([]);
        setLoadError("Could not load rankings right now. Please try again.");
      }
    } finally {
      if (requestSeqRef.current === seq) {
        setIsLoadingView(false);
      }
    }
  }

  const monthIndex = months.indexOf(selectedMonth);
  const canGoNewer = monthIndex > 0;
  const canGoOlder = monthIndex >= 0 && monthIndex < months.length - 1;
  const periodLabel = view === "monthly" ? formatMonthLabel(selectedMonth) : undefined;

  function toggleSort(field: SortField) {
    if (sortField === field) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortOrder(field === "name" || field === "rank" ? "asc" : "desc");
    }
  }

  const sorted = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = query
      ? rankings.filter((r) =>
          (r.full_name || r.display_name || "").toLowerCase().includes(query)
        )
      : rankings;

    return filtered.toSorted((a, b) => {
      let comparison = 0;
      switch (sortField) {
        case "rank":
          // Unranked players have no rank: last in either direction.
          if (a.rank === null || b.rank === null) {
            return a.rank === b.rank ? 0 : a.rank === null ? 1 : -1;
          }
          comparison = a.rank - b.rank;
          break;
        case "name":
          comparison = (a.full_name || a.display_name || "").localeCompare(
            b.full_name || b.display_name || ""
          );
          break;
        case "rating":
          comparison = Number(a.skill_rating || 0) - Number(b.skill_rating || 0);
          break;
        case "games":
          comparison = (a.games_played || 0) - (b.games_played || 0);
          if (comparison === 0) {
            comparison = (a.games_won || 0) - (b.games_won || 0);
          }
          break;
        case "won":
          comparison = (a.games_won || 0) - (b.games_won || 0);
          if (comparison === 0) {
            comparison = (a.games_played || 0) - (b.games_played || 0);
          }
          break;
        case "win_rate":
          comparison = (a.win_rate || 0) - (b.win_rate || 0);
          if (comparison === 0) {
            comparison = (a.games_won || 0) - (b.games_won || 0);
          }
          break;
        case "point_diff":
          comparison = (a.point_diff || 0) - (b.point_diff || 0);
          if (comparison === 0) {
            comparison = (a.games_won || 0) - (b.games_won || 0);
          }
          break;
        default:
          comparison = 0;
      }
      return sortOrder === "asc" ? comparison : -comparison;
    });
  }, [rankings, search, sortField, sortOrder]);

  async function handleViewPlayer(player: RankedPlayer) {
    const seq = ++matchReqSeqRef.current;
    setSelectedPlayer(player);
    setIsLoadingMatches(true);
    setPlayerMatches([]);
    try {
      const activeView = viewRef.current;
      const range = activeView === "monthly" ? monthRangePht(selectedMonthRef.current) : null;
      const history = await getPlayerMatchHistory(player.id, {
        limit: 100,
        includePlacements: true,
        rankedOnly: activeView === "monthly",
        ...(range ? { since: range.since, until: range.until } : {}),
      });
      if (matchReqSeqRef.current === seq) {
        setPlayerMatches(history || []);
      }
    } catch (err) {
      console.error("Error fetching player match history:", err);
    } finally {
      if (matchReqSeqRef.current === seq) {
        setIsLoadingMatches(false);
      }
    }
  }

  // The podium already shows the first three ranked players, so the list starts after
  // them. By position, not rank number: a fourth player tied for 3rd still shows here.
  const isDefaultView = sortField === "rank" && sortOrder === "asc" && !search.trim();
  const rankedCount = rankings.filter((p) => p.rank !== null).length;
  const listRows = isDefaultView ? sorted.filter((p) => p.rank !== null).slice(3) : sorted;
  const newPlayers = sorted.filter((p) => p.rank === null);
  const currentPlayer = useMemo(
    () => (currentUserId ? rankings.find((p) => p.id === currentUserId) ?? null : null),
    [rankings, currentUserId],
  );
  const isCurrentPlayerInLadder = Boolean(
    currentPlayer &&
      (listRows.some((p) => p.id === currentPlayer.id) || newPlayers.some((p) => p.id === currentPlayer.id)),
  );

  function jumpToCurrentPlayer() {
    if (!currentPlayer) return;
    document.getElementById(`player-row-${currentPlayer.id}`)?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  }

  function openPhoto(p: RankedPlayer) {
    if (!p.avatar_url) return;
    setPhotoTarget({ id: p.id, name: p.full_name || p.display_name || "Player", avatarUrl: p.avatar_url });
  }

  return (
    <div className="mx-auto max-w-5xl px-3.5 sm:px-6 py-6 sm:py-8 space-y-6 sm:space-y-8">
      {/* Period switcher: always visible so empty months never trap the user */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div
          role="tablist"
          aria-label="Rankings period"
          className="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900 p-1 self-start"
        >
          <button
            type="button"
            role="tab"
            aria-selected={view === "all_time"}
            onClick={() => void loadView("all_time", selectedMonth)}
            className={`rounded-lg px-4 py-2 text-sm font-bold transition-colors cursor-pointer ${
              view === "all_time"
                ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
            }`}
          >
            All-Time
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === "monthly"}
            onClick={() => void loadView("monthly", selectedMonth)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-bold transition-colors cursor-pointer ${
              view === "monthly"
                ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
            }`}
          >
            <Calendar className="h-3.5 w-3.5" aria-hidden />
            Monthly
          </button>
        </div>

        {view === "monthly" && (
          <div className="inline-flex items-center gap-1.5 self-start sm:self-auto">
            <button
              type="button"
              disabled={!canGoOlder || isLoadingView}
              onClick={() => canGoOlder && void loadView("monthly", months[monthIndex + 1])}
              aria-label="Previous month"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden />
            </button>

            <select
              aria-label="Select ranking month"
              value={selectedMonth}
              disabled={isLoadingView}
              onChange={(e) => void loadView("monthly", e.target.value)}
              className="h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 text-sm font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
            >
              {months.map((m) => (
                <option key={m} value={m}>
                  {formatMonthLabel(m)}
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={!canGoNewer || isLoadingView}
              onClick={() => canGoNewer && void loadView("monthly", months[monthIndex - 1])}
              aria-label="Next month"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" aria-hidden />
            </button>
          </div>
        )}
      </div>

      {view === "monthly" && champions.length > 0 && (
        <MonthlyChampionsStrip
          champions={champions}
          activeMonth={selectedMonth}
          onSelectMonth={(m) => void loadView("monthly", m)}
        />
      )}

      {!isLoadingView && !loadError && currentPlayer && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-500/10 px-4 py-2.5">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100">
            <span className="rounded-full bg-emerald-600/15 dark:bg-[#d4e938]/15 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide text-emerald-700 dark:text-[#d4e938]">
              You
            </span>
            <span className="font-mono font-black">
              {currentPlayer.rank !== null ? `#${currentPlayer.rank}` : "Unranked"}
            </span>
            <span className="text-slate-400">·</span>
            {view === "monthly" ? (
              <span className="font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                {currentPlayer.games_won}W {currentPlayer.games_lost}L · {currentPlayer.win_rate}%
              </span>
            ) : (
              <span className="font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                {currentPlayer.skill_rating.toFixed(2)} ({ratingLevel(currentPlayer.skill_rating)})
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {isCurrentPlayerInLadder && (
              <button
                type="button"
                onClick={jumpToCurrentPlayer}
                className="text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                Jump to row
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleViewPlayer(currentPlayer)}
              className="rounded-lg border border-emerald-500/30 bg-white/80 dark:bg-slate-900/70 px-2.5 py-1 text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
            >
              My stats
            </button>
          </div>
        </div>
      )}

      {isLoadingView ? (
        <Card className="border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-12 text-center shadow-sm">
          <Loader2 className="mx-auto h-8 w-8 animate-spin text-emerald-500 mb-3" />
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
            Loading {view === "monthly" ? `${periodLabel} rankings` : "all-time rankings"}...
          </p>
        </Card>
      ) : loadError ? (
        <Card className="border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-12 text-center shadow-sm">
          <Trophy className="mx-auto h-12 w-12 text-slate-300 dark:text-slate-600 mb-3" />
          <h1 className="text-base font-bold text-slate-900 dark:text-slate-100">Unable to load rankings</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">{loadError}</p>
        </Card>
      ) : rankings.length === 0 ? (
        <Card className="border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-12 text-center shadow-sm">
          <Trophy className="mx-auto h-12 w-12 text-slate-300 dark:text-slate-600 mb-3" />
          <h1 className="text-base font-bold text-slate-900 dark:text-slate-100">
            {view === "monthly" ? `No ranked games in ${periodLabel} yet` : "No rankings yet"}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
            {view === "monthly"
              ? "Finished ranked games from this month will appear here automatically."
              : "Rankings show up once players are added. Ratings move after every ranked game."}
          </p>
        </Card>
      ) : (
        <>
          <RankingsPodium
            podiumRef={podiumRef}
            slots={podiumSlots(rankings)}
            totalPlayers={rankings.length}
            mode={view}
            periodLabel={periodLabel}
            currentUserId={currentUserId}
            onView={handleViewPlayer}
            onPhoto={openPhoto}
            action={
              <SharePodiumButton
                targetRef={podiumRef}
                filename={
                  view === "monthly"
                    ? `${selectedMonth}-rankings-podium.png`
                    : "all-time-rankings-podium.png"
                }
                shareTitle={
                  view === "monthly" && periodLabel
                    ? `${periodLabel} Pickleball Rankings`
                    : "All-Time Pickleball Rankings"
                }
              />
            }
          />

          {/* Everyone else */}
          <section aria-labelledby="ladder-heading" className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <h2 id="ladder-heading" className="text-lg font-extrabold text-slate-900 dark:text-slate-100">
                {isDefaultView ? "The rest of the ladder" : `${listRows.length} ${listRows.length === 1 ? "player" : "players"}`}
              </h2>
              <div className="flex items-center gap-2">
                <div className="relative flex-1 sm:w-64">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" aria-hidden />
                  <input
                    type="search"
                    placeholder="Search players"
                    aria-label="Search players"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-9 pr-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                  />
                </div>
                {/* Phones have no column headers, so sorting lives here */}
                <select
                  aria-label="Sort players"
                  value={`${sortField}:${sortOrder}`}
                  onChange={(e) => {
                    const [f, o] = e.target.value.split(":") as [SortField, SortOrder];
                    setSortField(f);
                    setSortOrder(o);
                  }}
                  className="sm:hidden h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2 text-sm text-slate-900 dark:text-slate-100"
                >
                  <option value="rank:asc">Rank</option>
                  {view === "monthly" ? (
                    <>
                      <option value="won:desc">Wins</option>
                      <option value="win_rate:desc">Win rate</option>
                      <option value="point_diff:desc">Point diff</option>
                      <option value="games:desc">Games</option>
                    </>
                  ) : (
                    <>
                      <option value="rating:desc">Rating</option>
                      <option value="won:desc">Wins</option>
                      <option value="win_rate:desc">Win rate</option>
                      <option value="games:desc">Games</option>
                    </>
                  )}
                  <option value="name:asc">Name</option>
                </select>
              </div>
            </div>

            {/* Ranked players all on the podium: nothing to list below it */}
            {isDefaultView && listRows.length === 0 && rankedCount > 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">Everyone ranked so far is on the podium.</p>
            ) : (
              <RankingsLadder
                rows={listRows}
                search={search}
                emptyMessage={view === "monthly" ? "No one is ranked this month yet." : "No one is ranked yet."}
                mode={view}
                currentUserId={currentUserId}
                sortField={sortField}
                sortOrder={sortOrder}
                onToggleSort={toggleSort}
                onView={handleViewPlayer}
                onPhoto={openPhoto}
              />
            )}
          </section>

          {isDefaultView && (
            <NewPlayersList
              players={newPlayers}
              mode={view}
              currentUserId={currentUserId}
              onView={handleViewPlayer}
              onPhoto={openPhoto}
            />
          )}
        </>
      )}

      {/* Player photo: anyone can view it; admins can remove it */}
      <PlayerPhotoViewer
        target={photoTarget}
        canRemove={canRemovePhotos}
        onClose={() => setPhotoTarget(null)}
        onRemoved={(id) => {
          setRankings((prev) => prev.map((p) => (p.id === id ? { ...p, avatar_url: null } : p)));
          setSelectedPlayer((prev) => (prev && prev.id === id ? { ...prev, avatar_url: null } : prev));
          for (const [k, list] of cacheRef.current.entries()) {
            cacheRef.current.set(
              k,
              list.map((p) => (p.id === id ? { ...p, avatar_url: null } : p)),
            );
          }
        }}
      />

      <PlayerStatsModal
        player={selectedPlayer}
        matches={playerMatches}
        isLoading={isLoadingMatches}
        mode={view}
        periodLabel={periodLabel}
        onClose={() => setSelectedPlayer(null)}
        onViewPhoto={setPhotoTarget}
      />
    </div>
  );
}
