"use client";

import { useRef, useState } from "react";
import { Check, Download, Loader2, Share2, X } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { formatRating } from "@/lib/utils";
import { formatPHTDate } from "@/lib/timezone";
import { ratingLevel } from "@/features/admin/utils/playerDirectory";
import type { LeaderboardMode, RankedPlayer } from "../api/rankingActions";
import { HOT_STREAK_MIN } from "../utils/form";
import { formatPointDiff } from "../utils/leaderboardModes";

interface SharePodiumButtonProps {
  slots: (RankedPlayer | null)[];
  totalPlayers: number;
  mode: LeaderboardMode;
  periodLabel?: string;
  filename: string;
}

const RANK_BADGE = {
  1: { bg: "#FBF3DB", fg: "#956400", border: "#E8D8A6", label: "01 · CHAMPION" },
  2: { bg: "#EFEFED", fg: "#37352F", border: "#DCDCD7", label: "02 · RUNNER-UP" },
  3: { bg: "#F6ECE4", fg: "#7C4A22", border: "#E3CBB8", label: "03 · THIRD PLACE" },
} as const;

type Place = 1 | 2 | 3;

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "P";
}

function Avatar({ player, size }: { player: RankedPlayer | null; size: number }) {
  const name = player ? player.full_name || player.display_name || "Player" : "";
  if (player?.avatar_url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={player.avatar_url}
        alt=""
        crossOrigin="anonymous"
        style={{
          width: `${size}px`,
          height: `${size}px`,
          borderRadius: "10px",
          objectFit: "cover",
          display: "block",
          border: "1px solid #EAEAEA",
          background: "#F7F6F3",
          flexShrink: 0,
        }}
      />
    );
  }
  return (
    <div
      style={{
        width: `${size}px`,
        height: `${size}px`,
        borderRadius: "10px",
        border: "1px solid #EAEAEA",
        background: "#F7F6F3",
        color: player ? "#2F3437" : "#A3A29E",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontFamily: "'Geist Mono', 'SF Mono', monospace",
        fontSize: `${Math.round(size * 0.32)}px`,
        fontWeight: 700,
        flexShrink: 0,
      }}
    >
      {player ? initials(name) : "—"}
    </div>
  );
}

/**
 * Editorial 1080×1080 podium sheet: warm monochrome canvas (#F7F6F3), pure white
 * 1px-bordered bento cards, zero gradients, zero drop shadows, muted spot pastels.
 */
function PodiumPosterCanvas({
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
  const [first, second, third] = slots;
  const headline = isMonthly
    ? `${periodLabel ?? "Monthly"} Standings`
    : "All-Time Club Standings";
  const subcopy = isMonthly
    ? `Ranked by wins, win rate, and point differential across ${totalPlayers} active ${totalPlayers === 1 ? "player" : "players"}.`
    : `Official Elo rankings across ${totalPlayers} club ${totalPlayers === 1 ? "player" : "players"}.`;
  const dateStamp = formatPHTDate(new Date(), { month: "short", day: "numeric", year: "numeric" });

  function renderSecondaryCard(player: RankedPlayer | null, place: 2 | 3) {
    const rank = player?.rank ?? place;
    const badge = RANK_BADGE[Math.min(3, rank) as Place];
    const name = player ? player.full_name || player.display_name || "Player" : "Open spot";

    return (
      <div
        style={{
          background: "#FFFFFF",
          border: "1px solid #EAEAEA",
          borderRadius: "12px",
          padding: "32px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          gap: "24px",
          boxSizing: "border-box",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px" }}>
          <span
            style={{
              display: "inline-block",
              padding: "6px 12px",
              borderRadius: "9999px",
              background: badge.bg,
              border: `1px solid ${badge.border}`,
              color: badge.fg,
              fontFamily: "'Geist Mono', 'SF Mono', monospace",
              fontSize: "13px",
              fontWeight: 700,
              letterSpacing: "0.06em",
            }}
          >
            {badge.label}
          </span>
          {player && player.win_streak >= HOT_STREAK_MIN && (
            <span
              style={{
                padding: "5px 10px",
                borderRadius: "9999px",
                background: "#EDF3EC",
                color: "#346538",
                fontFamily: "'Geist Mono', 'SF Mono', monospace",
                fontSize: "12px",
                fontWeight: 700,
                letterSpacing: "0.04em",
              }}
            >
              {player.win_streak}W STREAK
            </span>
          )}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "20px" }}>
          <Avatar player={player} size={92} />
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontSize: "26px",
                fontWeight: 700,
                color: player ? "#111111" : "#9B9A97",
                letterSpacing: "-0.02em",
                lineHeight: 1.2,
              }}
            >
              {name}
            </div>
            {player && (
              <div
                style={{
                  marginTop: "6px",
                  fontFamily: "'Geist Mono', 'SF Mono', monospace",
                  fontSize: "15px",
                  color: "#787774",
                }}
              >
                {isMonthly
                  ? `${player.games_won}W – ${player.games_lost}L · ${player.win_rate}% · ${formatPointDiff(player.point_diff)} pts`
                  : `${ratingLevel(player.skill_rating)} · ${player.games_won}W – ${player.games_lost}L · ${player.win_rate}%`}
              </div>
            )}
          </div>
        </div>

        <div
          style={{
            borderTop: "1px solid #EAEAEA",
            paddingTop: "18px",
            display: "flex",
            alignItems: "baseline",
            justifyContent: "space-between",
          }}
        >
          <span
            style={{
              fontFamily: "'Geist Mono', 'SF Mono', monospace",
              fontSize: "12px",
              fontWeight: 600,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              color: "#787774",
            }}
          >
            {isMonthly ? "Monthly Record" : "Skill Rating"}
          </span>
          <span
            style={{
              fontFamily: "'Geist Mono', 'SF Mono', monospace",
              fontSize: "28px",
              fontWeight: 700,
              color: "#111111",
              letterSpacing: "-0.02em",
            }}
          >
            {player
              ? isMonthly
                ? `${player.games_won} Wins`
                : formatRating(player.skill_rating)
              : "—"}
          </span>
        </div>
      </div>
    );
  }

  const firstRank = first?.rank ?? 1;
  const firstBadge = RANK_BADGE[Math.min(3, firstRank) as Place];
  const firstName = first ? first.full_name || first.display_name || "Player" : "Open spot";

  return (
    <div
      style={{
        width: "1080px",
        height: "1080px",
        background: "#F7F6F3",
        color: "#2F3437",
        fontFamily: "'Geist Sans', 'SF Pro Display', 'Helvetica Neue', sans-serif",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: "64px",
        boxSizing: "border-box",
      }}
    >
      {/* Editorial Masthead */}
      <div style={{ borderBottom: "1px solid #EAEAEA", paddingBottom: "32px" }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            fontFamily: "'Geist Mono', 'SF Mono', monospace",
            fontSize: "14px",
            fontWeight: 600,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            color: "#787774",
          }}
        >
          <span>DCTECH PICKLEBALL CLUB</span>
          <span>AS OF {dateStamp.toUpperCase()} · PHT</span>
        </div>

        <h1
          style={{
            margin: "20px 0 12px",
            fontFamily: "Georgia, 'Times New Roman', serif",
            fontSize: "64px",
            fontWeight: 700,
            letterSpacing: "-0.03em",
            lineHeight: 1.08,
            color: "#111111",
          }}
        >
          {headline}
        </h1>

        <p
          style={{
            margin: 0,
            fontSize: "20px",
            lineHeight: 1.5,
            color: "#787774",
          }}
        >
          {subcopy}
        </p>
      </div>

      {/* Asymmetrical Flat Bento Grid: #1 Full-Width Feature + #2 & #3 Split */}
      <div style={{ display: "flex", flexDirection: "column", gap: "24px", flex: 1, justifyContent: "center", padding: "28px 0" }}>
        {/* #1 Champion Card */}
        <div
          style={{
            background: "#FFFFFF",
            border: "1px solid #EAEAEA",
            borderRadius: "12px",
            padding: "40px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "32px",
            boxSizing: "border-box",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "28px", minWidth: 0 }}>
            <Avatar player={first} size={136} />
            <div style={{ minWidth: 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "14px" }}>
                <span
                  style={{
                    display: "inline-block",
                    padding: "6px 14px",
                    borderRadius: "9999px",
                    background: firstBadge.bg,
                    border: `1px solid ${firstBadge.border}`,
                    color: firstBadge.fg,
                    fontFamily: "'Geist Mono', 'SF Mono', monospace",
                    fontSize: "13px",
                    fontWeight: 700,
                    letterSpacing: "0.06em",
                  }}
                >
                  {firstBadge.label}
                </span>
                {first && first.win_streak >= HOT_STREAK_MIN && (
                  <span
                    style={{
                      padding: "6px 12px",
                      borderRadius: "9999px",
                      background: "#EDF3EC",
                      color: "#346538",
                      fontFamily: "'Geist Mono', 'SF Mono', monospace",
                      fontSize: "13px",
                      fontWeight: 700,
                      letterSpacing: "0.05em",
                    }}
                  >
                    {first.win_streak}W STREAK
                  </span>
                )}
              </div>

              <div
                style={{
                  fontFamily: "Georgia, 'Times New Roman', serif",
                  fontSize: "42px",
                  fontWeight: 700,
                  letterSpacing: "-0.025em",
                  lineHeight: 1.1,
                  color: first ? "#111111" : "#9B9A97",
                }}
              >
                {firstName}
              </div>

              {first && (
                <div
                  style={{
                    marginTop: "10px",
                    fontFamily: "'Geist Mono', 'SF Mono', monospace",
                    fontSize: "17px",
                    color: "#787774",
                  }}
                >
                  {isMonthly
                    ? `${first.games_won}W – ${first.games_lost}L · ${first.win_rate}% Win Rate · ${formatPointDiff(first.point_diff)} Point Diff`
                    : `${ratingLevel(first.skill_rating)} · ${first.games_won}W – ${first.games_lost}L · ${first.win_rate}% Win Rate`}
                </div>
              )}
            </div>
          </div>

          {first && (
            <div
              style={{
                borderLeft: "1px solid #EAEAEA",
                paddingLeft: "32px",
                textAlign: "right",
                flexShrink: 0,
              }}
            >
              <div
                style={{
                  fontFamily: "'Geist Mono', 'SF Mono', monospace",
                  fontSize: "13px",
                  fontWeight: 600,
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  color: "#787774",
                }}
              >
                {isMonthly ? "Wins" : "Rating"}
              </div>
              <div
                style={{
                  marginTop: "6px",
                  fontFamily: "'Geist Mono', 'SF Mono', monospace",
                  fontSize: "56px",
                  fontWeight: 700,
                  letterSpacing: "-0.03em",
                  lineHeight: 1,
                  color: "#111111",
                }}
              >
                {isMonthly ? first.games_won : formatRating(first.skill_rating)}
              </div>
            </div>
          )}
        </div>

        {/* #2 and #3 Side-by-Side */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "24px" }}>
          {renderSecondaryCard(second, 2)}
          {renderSecondaryCard(third, 3)}
        </div>
      </div>

      {/* Minimal Hairline Footer */}
      <div
        style={{
          borderTop: "1px solid #EAEAEA",
          paddingTop: "20px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          fontFamily: "'Geist Mono', 'SF Mono', monospace",
          fontSize: "14px",
          color: "#787774",
        }}
      >
        <span>DCTECH Pickleball Club</span>
        <span>Official Ranked Standings</span>
      </div>
    </div>
  );
}

/** Opens a minimalist editorial preview modal of the 1080×1080 podium card and exports/shares it as PNG. */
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
              title: mode === "monthly" && periodLabel ? `${periodLabel} Pickleball Standings` : "DCTECH Pickleball Standings",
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
      console.error("Failed to export podium card:", err);
      setStatus("idle");
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="inline-flex h-10 shrink-0 items-center gap-1.5 self-start sm:self-auto rounded-lg border border-white/15 bg-white/10 px-3.5 text-xs font-bold text-white hover:bg-white/15 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-[#d4e938]"
      >
        <Share2 className="h-3.5 w-3.5" aria-hidden />
        Share podium
      </button>

      <Modal isOpen={isOpen} onClose={() => setIsOpen(false)}>
        <div className="relative w-[min(92vw,440px)] rounded-xl border border-[#EAEAEA] bg-[#FFFFFF] p-5 space-y-4 cursor-default">
          <div className="flex items-center justify-between border-b border-[#EAEAEA] pb-3">
            <div>
              <h2 className="text-sm font-bold text-[#111111]">Share Standings Card</h2>
              <p className="text-xs text-[#787774]">1080×1080 editorial PNG</p>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Close share preview"
              className="flex h-8 w-8 items-center justify-center rounded-md border border-[#EAEAEA] bg-[#F7F6F3] text-[#2F3437] hover:bg-[#EFEFED] cursor-pointer transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Scaled Live Preview */}
          <div className="relative mx-auto aspect-square w-full max-w-[380px] overflow-hidden rounded-lg border border-[#EAEAEA] bg-[#F7F6F3]">
            <div
              style={{
                width: "1080px",
                height: "1080px",
                transform: "scale(0.352)",
                transformOrigin: "top left",
                pointerEvents: "none",
              }}
            >
              <PodiumPosterCanvas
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
              <PodiumPosterCanvas
                slots={slots}
                totalPlayers={totalPlayers}
                mode={mode}
                periodLabel={periodLabel}
              />
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              disabled={status === "busy"}
              onClick={() => void exportImage(false)}
              className="flex-1 inline-flex h-10 items-center justify-center gap-2 rounded-md bg-[#111111] hover:bg-[#333333] active:scale-[0.98] text-white text-xs font-semibold cursor-pointer disabled:opacity-50 transition"
            >
              {status === "busy" ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                  Generating...
                </>
              ) : status === "done" ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden />
                  Saved
                </>
              ) : (
                <>
                  <Download className="h-3.5 w-3.5" aria-hidden />
                  Download PNG
                </>
              )}
            </button>

            <button
              type="button"
              disabled={status === "busy"}
              onClick={() => void exportImage(true)}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-md border border-[#EAEAEA] bg-[#F7F6F3] hover:bg-[#EFEFED] active:scale-[0.98] px-4 text-xs font-semibold text-[#111111] cursor-pointer disabled:opacity-50 transition"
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
