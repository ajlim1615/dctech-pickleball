"use client";

import { useRef, useState } from "react";
import { Check, Crown, Download, Flame, Loader2, Share2, X } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { formatRating } from "@/lib/utils";
import { formatPHTDate } from "@/lib/timezone";
import { ratingLevel } from "@/features/admin/utils/playerDirectory";
import type { LeaderboardMode, RankedPlayer } from "../api/rankingActions";
import { RATING_RULES } from "../ratingConfig";
import { HOT_STREAK_MIN } from "../utils/form";
import { formatPointDiff } from "../utils/leaderboardModes";

interface SharePodiumButtonProps {
  slots: (RankedPlayer | null)[];
  totalPlayers: number;
  mode: LeaderboardMode;
  periodLabel?: string;
  filename: string;
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "P";
}

function padRank(rank: number) {
  return rank < 10 ? `#0${rank}` : `#${rank}`;
}

function RunnerUpCard({
  player,
  place,
  mode,
}: {
  player: RankedPlayer | null;
  place: 2 | 3;
  mode: LeaderboardMode;
}) {
  const isMonthly = mode === "monthly";
  const rank = player?.rank ?? place;
  const accent = rank === 1 ? "#f5c84c" : rank === 2 ? "#cbd5e1" : "#d98b4a";
  const label = player?.tied ? "TIED" : place === 2 ? "RUNNER-UP" : "THIRD PLACE";
  const name = player ? player.full_name || player.display_name || "Player" : "Open spot";

  return (
    <div
      style={{
        backgroundColor: "#131e2c",
        border: player ? "1px solid #243245" : "2px dashed #243245",
        borderTop: `4px solid ${accent}`,
        borderRadius: "24px",
        padding: "26px 28px",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        gap: "18px",
        boxSizing: "border-box",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span
          style={{
            fontSize: "24px",
            fontWeight: 900,
            letterSpacing: "0.02em",
            color: accent,
          }}
        >
          {padRank(rank)}
        </span>
        <span
          style={{
            fontSize: "13px",
            fontWeight: 800,
            letterSpacing: "0.14em",
            color: "#8fa1b8",
          }}
        >
          {label}
        </span>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
        {player?.avatar_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={player.avatar_url}
            alt=""
            crossOrigin="anonymous"
            style={{
              width: "84px",
              height: "84px",
              borderRadius: "18px",
              objectFit: "cover",
              border: `2px solid ${accent}`,
              backgroundColor: "#0c131c",
              flexShrink: 0,
              display: "block",
            }}
          />
        ) : (
          <div
            style={{
              width: "84px",
              height: "84px",
              borderRadius: "18px",
              border: player ? `2px solid ${accent}` : "2px dashed #334155",
              backgroundColor: "#0c131c",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "28px",
              fontWeight: 800,
              color: player ? "#e2e8f0" : "#475569",
              flexShrink: 0,
            }}
          >
            {player ? initials(name) : "—"}
          </div>
        )}

        <div style={{ minWidth: 0, flex: 1 }}>
          <div
            style={{
              fontSize: "25px",
              fontWeight: 800,
              lineHeight: 1.15,
              color: player ? "#ffffff" : "#64748b",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {name}
          </div>
          {player ? (
            <div
              style={{
                marginTop: "6px",
                fontSize: "17px",
                fontWeight: 700,
                color: "#cbd5e1",
              }}
            >
              {isMonthly
                ? `${player.games_won}-${player.games_lost} · ${player.win_rate}% · ${formatPointDiff(player.point_diff)} pts`
                : `${formatRating(player.skill_rating)} · ${ratingLevel(player.skill_rating)} · ${player.win_rate}%`}
            </div>
          ) : (
            <div style={{ marginTop: "6px", fontSize: "15px", fontWeight: 600, color: "#64748b" }}>
              Unclaimed
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function EditorialPosterCanvas({
  slots,
  totalPlayers,
  mode,
  periodLabel,
}: {
  slots: (RankedPlayer | null)[];
  totalPlayers: number;
  mode: LeaderboardMode;
  periodLabel?: string;
}) {
  const isMonthly = mode === "monthly";
  const champion = slots[0] ?? null;
  const second = slots[1] ?? null;
  const third = slots[2] ?? null;

  const title = isMonthly ? (periodLabel ?? "Monthly").toUpperCase() : "ALL-TIME";
  const subtitle = isMonthly
    ? "MONTHLY STANDINGS · WINS, WIN RATE & POINT DIFF"
    : "CLUB ELO STANDINGS · OFFICIAL RANKED LADDER";
  const dateStamp = formatPHTDate(new Date(), { month: "short", day: "numeric", year: "numeric" }).toUpperCase();
  const championName = champion ? champion.full_name || champion.display_name || "Player" : "No champion yet";

  return (
    <div
      style={{
        position: "relative",
        width: "1080px",
        height: "1080px",
        overflow: "hidden",
        backgroundColor: "#0c131c",
        color: "#ffffff",
        fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: "58px 64px 48px",
        boxSizing: "border-box",
      }}
    >
      {/* Crisp solid top accent bar */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: "10px",
          backgroundColor: "#d4e938",
        }}
      />

      {/* Masthead */}
      <div
        style={{
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: "24px",
          borderBottom: "1px solid #1e2c3e",
          paddingBottom: "28px",
        }}
      >
        <div>
          <h1
            style={{
              margin: 0,
              fontSize: "64px",
              fontWeight: 900,
              letterSpacing: "-0.03em",
              lineHeight: 0.98,
              color: "#ffffff",
            }}
          >
            {title}
          </h1>
          <p
            style={{
              margin: "12px 0 0",
              fontSize: "16px",
              fontWeight: 700,
              letterSpacing: "0.12em",
              color: "#8fa1b8",
            }}
          >
            {subtitle}
          </p>
        </div>

        <div
          style={{
            backgroundColor: "#d4e938",
            color: "#0c131c",
            padding: "10px 18px",
            borderRadius: "10px",
            fontSize: "15px",
            fontWeight: 900,
            letterSpacing: "0.12em",
            textTransform: "uppercase",
            flexShrink: 0,
            marginTop: "6px",
          }}
        >
          DCTECH PICKLEBALL
        </div>
      </div>

      {/* Hero #01 Champion Spotlight */}
      <div
        style={{
          backgroundColor: "#131e2c",
          border: "2px solid #f5c84c",
          borderRadius: "28px",
          padding: "36px",
          display: "flex",
          alignItems: "center",
          gap: "36px",
          boxSizing: "border-box",
        }}
      >
        {champion?.avatar_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={champion.avatar_url}
            alt=""
            crossOrigin="anonymous"
            style={{
              width: "236px",
              height: "236px",
              borderRadius: "24px",
              objectFit: "cover",
              border: "3px solid #f5c84c",
              backgroundColor: "#0c131c",
              flexShrink: 0,
              display: "block",
            }}
          />
        ) : (
          <div
            style={{
              width: "236px",
              height: "236px",
              borderRadius: "24px",
              border: champion ? "3px solid #f5c84c" : "2px dashed #334155",
              backgroundColor: "#0c131c",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "68px",
              fontWeight: 900,
              color: champion ? "#f5c84c" : "#475569",
              flexShrink: 0,
            }}
          >
            {champion ? initials(championName) : "?"}
          </div>
        )}

        <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "14px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                backgroundColor: "#f5c84c",
                color: "#2b1a00",
                padding: "6px 14px",
                borderRadius: "8px",
                fontSize: "15px",
                fontWeight: 900,
                letterSpacing: "0.1em",
              }}
            >
              <Crown size={16} strokeWidth={2.6} />
              {champion?.tied ? "#01 · TIED LEADER" : "#01 · CHAMPION"}
            </span>

            {champion && champion.win_streak >= HOT_STREAK_MIN && (
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "5px",
                  backgroundColor: "#2a1b12",
                  border: "1px solid #f97316",
                  color: "#fdba74",
                  padding: "6px 12px",
                  borderRadius: "8px",
                  fontSize: "14px",
                  fontWeight: 800,
                  letterSpacing: "0.06em",
                }}
              >
                <Flame size={15} />
                {champion.win_streak}W STREAK
              </span>
            )}
          </div>

          <div
            style={{
              fontSize: "46px",
              fontWeight: 900,
              lineHeight: 1.06,
              letterSpacing: "-0.02em",
              color: "#ffffff",
            }}
          >
            {championName}
          </div>

          {champion && (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(3, 1fr)",
                gap: "12px",
                marginTop: "6px",
                paddingTop: "18px",
                borderTop: "1px solid #243245",
              }}
            >
              {isMonthly ? (
                <>
                  <div>
                    <div style={{ fontSize: "12px", fontWeight: 700, letterSpacing: "0.12em", color: "#8fa1b8" }}>
                      RECORD
                    </div>
                    <div style={{ marginTop: "4px", fontSize: "30px", fontWeight: 900, color: "#d4e938" }}>
                      {champion.games_won}-{champion.games_lost}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: "12px", fontWeight: 700, letterSpacing: "0.12em", color: "#8fa1b8" }}>
                      WIN RATE
                    </div>
                    <div style={{ marginTop: "4px", fontSize: "30px", fontWeight: 900, color: "#ffffff" }}>
                      {champion.win_rate}%
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: "12px", fontWeight: 700, letterSpacing: "0.12em", color: "#8fa1b8" }}>
                      POINT DIFF
                    </div>
                    <div style={{ marginTop: "4px", fontSize: "30px", fontWeight: 900, color: "#34d399" }}>
                      {formatPointDiff(champion.point_diff)}
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <div style={{ fontSize: "12px", fontWeight: 700, letterSpacing: "0.12em", color: "#8fa1b8" }}>
                      RATING
                    </div>
                    <div style={{ marginTop: "4px", fontSize: "30px", fontWeight: 900, color: "#d4e938" }}>
                      {formatRating(champion.skill_rating)}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: "12px", fontWeight: 700, letterSpacing: "0.12em", color: "#8fa1b8" }}>
                      TIER
                    </div>
                    <div style={{ marginTop: "4px", fontSize: "24px", fontWeight: 800, color: "#ffffff", lineHeight: 1.25 }}>
                      {ratingLevel(champion.skill_rating)}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: "12px", fontWeight: 700, letterSpacing: "0.12em", color: "#8fa1b8" }}>
                      RECORD
                    </div>
                    <div style={{ marginTop: "4px", fontSize: "28px", fontWeight: 900, color: "#34d399" }}>
                      {champion.games_won}W-{champion.games_lost}L
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* #02 & #03 Split Row */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: "24px",
        }}
      >
        <RunnerUpCard player={second} place={2} mode={mode} />
        <RunnerUpCard player={third} place={3} mode={mode} />
      </div>

      {/* Single Minimal Footer */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          borderTop: "1px solid #1e2c3e",
          paddingTop: "20px",
          fontSize: "15px",
          fontWeight: 700,
          letterSpacing: "0.1em",
          color: "#8fa1b8",
        }}
      >
        <span>
          {isMonthly
            ? `${totalPlayers} ACTIVE ${totalPlayers === 1 ? "PLAYER" : "PLAYERS"} · MIN ${RATING_RULES.monthlyQualifyGames} GAMES`
            : `${totalPlayers} CLUB ${totalPlayers === 1 ? "PLAYER" : "PLAYERS"} · MIN ${RATING_RULES.qualifyGames} GAMES`}
        </span>
        <span>AS OF {dateStamp} · PHT</span>
      </div>
    </div>
  );
}

/** Opens a preview modal of the 1080×1080 flat editorial standings poster and exports/shares as PNG. */
export function SharePodiumButton({
  slots,
  totalPlayers,
  mode,
  periodLabel,
  filename,
}: SharePodiumButtonProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [status, setStatus] = useState<"idle" | "busy" | "done">("idle");
  const exportRef = useRef<HTMLDivElement>(null);

  async function exportImage(preferNativeShare: boolean) {
    const node = exportRef.current;
    if (!node || status === "busy") return;

    setStatus("busy");
    try {
      const { toPng } = await import("html-to-image");
      const dataUrl = await toPng(node, {
        cacheBust: true,
        pixelRatio: 1,
        width: 1080,
        height: 1080,
      });

      if (preferNativeShare) {
        const res = await fetch(dataUrl);
        const blob = await res.blob();
        const file = new File([blob], filename, { type: "image/png" });
        if (typeof navigator !== "undefined" && navigator.canShare?.({ files: [file] })) {
          try {
            await navigator.share({
              title: mode === "monthly" && periodLabel ? `${periodLabel} Standings` : "DCTECH Pickleball Standings",
              files: [file],
            });
            setStatus("done");
            setTimeout(() => setStatus("idle"), 2000);
            return;
          } catch (err) {
            if (err instanceof DOMException && err.name === "AbortError") {
              setStatus("idle");
              return;
            }
          }
        }
      }

      const link = document.createElement("a");
      link.download = filename;
      link.href = dataUrl;
      link.click();
      setStatus("done");
      setTimeout(() => setStatus("idle"), 2000);
    } catch (err) {
      console.error("Failed to export standings poster:", err);
      setStatus("idle");
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="inline-flex h-10 shrink-0 items-center gap-1.5 self-start sm:self-auto rounded-xl border border-white/15 bg-white/10 px-3.5 text-xs font-bold text-white hover:bg-white/15 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-[#d4e938]"
      >
        <Share2 className="h-3.5 w-3.5" aria-hidden />
        Share podium
      </button>

      <Modal isOpen={isOpen} onClose={() => setIsOpen(false)}>
        <div className="relative w-[min(92vw,440px)] rounded-3xl border border-slate-800 bg-slate-950 p-4 sm:p-5 shadow-2xl space-y-4 cursor-default">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-extrabold text-white">Share Standings Poster</h2>
              <p className="text-xs text-slate-400">1080×1080 PNG ready for group chats & posts</p>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Close share preview"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-slate-300 hover:bg-white/20 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Scaled Live Preview */}
          <div className="relative mx-auto aspect-square w-full max-w-[380px] overflow-hidden rounded-2xl border border-slate-800 shadow-lg bg-[#0c131c]">
            <div
              style={{
                width: "1080px",
                height: "1080px",
                transform: "scale(0.352)",
                transformOrigin: "top left",
                pointerEvents: "none",
              }}
            >
              <EditorialPosterCanvas
                slots={slots}
                totalPlayers={totalPlayers}
                mode={mode}
                periodLabel={periodLabel}
              />
            </div>
          </div>

          {/* Off-screen full-resolution 1080x1080 node for crisp PNG capture */}
          <div
            aria-hidden
            style={{
              position: "fixed",
              left: "-10000px",
              top: 0,
              width: "1080px",
              height: "1080px",
              pointerEvents: "none",
            }}
          >
            <div ref={exportRef}>
              <EditorialPosterCanvas
                slots={slots}
                totalPlayers={totalPlayers}
                mode={mode}
                periodLabel={periodLabel}
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={status === "busy"}
              onClick={() => void exportImage(false)}
              className="flex-1 inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#d4e938] hover:bg-[#c5db28] text-slate-950 text-xs font-extrabold cursor-pointer disabled:opacity-50 transition-colors"
            >
              {status === "busy" ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                  Generating...
                </>
              ) : status === "done" ? (
                <>
                  <Check className="h-4 w-4" aria-hidden />
                  Saved!
                </>
              ) : (
                <>
                  <Download className="h-4 w-4" aria-hidden />
                  Download PNG
                </>
              )}
            </button>

            <button
              type="button"
              disabled={status === "busy"}
              onClick={() => void exportImage(true)}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/10 hover:bg-white/15 px-4 text-xs font-bold text-white cursor-pointer disabled:opacity-50 transition-colors"
            >
              <Share2 className="h-3.5 w-3.5" aria-hidden />
              Share
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
}
