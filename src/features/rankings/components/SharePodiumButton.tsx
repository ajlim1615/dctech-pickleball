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

const PODIUM_PLACES = {
  1: {
    accent: "#f5c84c",
    blockBg: "#172636",
    blockBorder: "#253a50",
    stepHeight: 270,
    avatarSize: 168,
    order: 2,
    tag: "CHAMPION",
  },
  2: {
    accent: "#cbd5e1",
    blockBg: "#121f2d",
    blockBorder: "#223447",
    stepHeight: 200,
    avatarSize: 136,
    order: 1,
    tag: "2ND PLACE",
  },
  3: {
    accent: "#d98b4a",
    blockBg: "#121f2d",
    blockBorder: "#223447",
    stepHeight: 152,
    avatarSize: 136,
    order: 3,
    tag: "3RD PLACE",
  },
} as const;

type Place = 1 | 2 | 3;

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "P";
}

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
  const title = isMonthly ? (periodLabel ?? "Monthly").toUpperCase() : "ALL-TIME";
  const subtitle = isMonthly
    ? "MONTHLY PODIUM · WINS, WIN RATE & POINT DIFF"
    : "CLUB ELO PODIUM · OFFICIAL TOP 3 STANDINGS";
  const dateStamp = formatPHTDate(new Date(), { month: "short", day: "numeric", year: "numeric" }).toUpperCase();

  return (
    <div
      style={{
        position: "relative",
        width: "1080px",
        height: "1080px",
        overflow: "hidden",
        backgroundColor: "#0b1622",
        color: "#ffffff",
        fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: "56px 64px 44px",
        boxSizing: "border-box",
      }}
    >
      {/* Solid top volt-lime bar */}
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

      {/* Subtle flat architectural court lines */}
      <svg
        viewBox="0 0 1080 1080"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}
      >
        <line x1="64" y1="215" x2="1016" y2="215" stroke="#172638" strokeWidth="2" />
        <line x1="64" y1="976" x2="1016" y2="976" stroke="#172638" strokeWidth="2" />
      </svg>

      {/* Editorial Masthead (single club badge, no footer repeat) */}
      <div
        style={{
          position: "relative",
          zIndex: 2,
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: "24px",
        }}
      >
        <div>
          <h1
            style={{
              margin: 0,
              fontSize: "62px",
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
              fontSize: "15px",
              fontWeight: 700,
              letterSpacing: "0.14em",
              color: "#8fa1b8",
            }}
          >
            {subtitle}
          </p>
        </div>

        <div
          style={{
            backgroundColor: "#d4e938",
            color: "#0b1622",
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

      {/* Stepped Podium Stage (2 · 1 · 3) */}
      <div
        style={{
          position: "relative",
          zIndex: 2,
          display: "grid",
          gridTemplateColumns: "1fr 1.14fr 1fr",
          alignItems: "end",
          gap: "24px",
          flex: 1,
          paddingTop: "24px",
          paddingBottom: "8px",
        }}
      >
        {slots.map((player, idx) => {
          const place = (idx + 1) as Place;
          const rank = player?.rank ?? place;
          const look = PODIUM_PLACES[Math.min(3, rank) as Place];
          const geometry = PODIUM_PLACES[place];
          const name = player ? player.full_name || player.display_name || "Player" : "Open spot";
          const blockTag = player?.tied ? "TIED" : look.tag;

          return (
            <div
              key={player ? player.id : `open-${place}`}
              style={{
                order: geometry.order,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                textAlign: "center",
              }}
            >
              {/* Player Info Above Step */}
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                {rank === 1 && player && (
                  <Crown
                    size={40}
                    strokeWidth={2.4}
                    style={{ color: "#f5c84c", marginBottom: "10px" }}
                  />
                )}

                {player?.avatar_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={player.avatar_url}
                    alt=""
                    crossOrigin="anonymous"
                    style={{
                      width: `${geometry.avatarSize}px`,
                      height: `${geometry.avatarSize}px`,
                      borderRadius: "999px",
                      objectFit: "cover",
                      border: `5px solid ${look.accent}`,
                      backgroundColor: "#121f2d",
                      display: "block",
                    }}
                  />
                ) : (
                  <div
                    style={{
                      width: `${geometry.avatarSize}px`,
                      height: `${geometry.avatarSize}px`,
                      borderRadius: "999px",
                      border: player ? `5px solid ${look.accent}` : "3px dashed #334155",
                      backgroundColor: "#121f2d",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: place === 1 ? "46px" : "36px",
                      fontWeight: 900,
                      color: player ? "#f1f5f9" : "#475569",
                    }}
                  >
                    {player ? initials(name) : "?"}
                  </div>
                )}

                <div
                  style={{
                    marginTop: "18px",
                    fontSize: place === 1 ? "27px" : "22px",
                    fontWeight: 900,
                    lineHeight: 1.15,
                    color: player ? "#ffffff" : "#64748b",
                    maxWidth: "290px",
                  }}
                >
                  {name}
                </div>

                {player && (
                  <>
                    {!isMonthly ? (
                      <>
                        <div
                          style={{
                            marginTop: "6px",
                            fontSize: place === 1 ? "34px" : "26px",
                            fontWeight: 900,
                            color: place === 1 ? "#d4e938" : "#e2e8f0",
                            lineHeight: 1.1,
                          }}
                        >
                          {formatRating(player.skill_rating)}
                        </div>
                        <div
                          style={{
                            marginTop: "4px",
                            fontSize: "15px",
                            fontWeight: 700,
                            color: "#8fa1b8",
                          }}
                        >
                          {ratingLevel(player.skill_rating)} · {player.games_won}W {player.games_lost}L
                        </div>
                      </>
                    ) : (
                      <div
                        style={{
                          marginTop: "8px",
                          fontSize: place === 1 ? "19px" : "17px",
                          fontWeight: 800,
                          color: place === 1 ? "#d4e938" : "#cbd5e1",
                        }}
                      >
                        {player.games_won}-{player.games_lost} · {player.win_rate}% · {formatPointDiff(player.point_diff)} pts
                      </div>
                    )}

                    {player.win_streak >= HOT_STREAK_MIN && (
                      <div
                        style={{
                          marginTop: "8px",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "5px",
                          padding: "4px 11px",
                          borderRadius: "8px",
                          backgroundColor: "#2a1b12",
                          border: "1px solid #f97316",
                          color: "#fdba74",
                          fontSize: "13px",
                          fontWeight: 800,
                          letterSpacing: "0.06em",
                        }}
                      >
                        <Flame size={13} />
                        {player.win_streak}W STREAK
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Architectural Flat Stepped Block (rank shown once, bold & clean) */}
              <div
                style={{
                  marginTop: "20px",
                  width: "100%",
                  height: `${geometry.stepHeight}px`,
                  borderTopLeftRadius: "24px",
                  borderTopRightRadius: "24px",
                  backgroundColor: look.blockBg,
                  borderTop: `6px solid ${look.accent}`,
                  borderLeft: `1px solid ${look.blockBorder}`,
                  borderRight: `1px solid ${look.blockBorder}`,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "24px 16px 20px",
                  boxSizing: "border-box",
                }}
              >
                <span
                  style={{
                    fontSize: place === 1 ? "104px" : "80px",
                    fontWeight: 900,
                    lineHeight: 0.9,
                    color: look.accent,
                    opacity: player ? 1 : 0.35,
                  }}
                >
                  {rank}
                </span>
                <span
                  style={{
                    fontSize: "13px",
                    fontWeight: 800,
                    letterSpacing: "0.16em",
                    color: player ? "#94a3b8" : "#475569",
                  }}
                >
                  {blockTag}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Minimal Footer */}
      <div
        style={{
          position: "relative",
          zIndex: 2,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          paddingTop: "18px",
          fontSize: "14px",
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

/** Opens a preview modal of the 1080×1080 flat stepped podium poster and exports/shares as PNG. */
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
              title: mode === "monthly" && periodLabel ? `${periodLabel} Podium` : "DCTECH Pickleball Podium",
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
      console.error("Failed to export podium poster:", err);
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
              <h2 className="text-sm font-extrabold text-white">Share Podium Card</h2>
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
          <div className="relative mx-auto aspect-square w-full max-w-[380px] overflow-hidden rounded-2xl border border-slate-800 shadow-lg bg-[#0b1622]">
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
