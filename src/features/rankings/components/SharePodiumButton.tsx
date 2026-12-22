"use client";

import { useRef, useState } from "react";
import { Check, Crown, Download, Flame, Loader2, Share2, X } from "@/components/ui/icons";
import { Modal } from "@/components/ui/modal";
import { formatRating } from "@/lib/utils";
import { formatPHTDate } from "@/lib/timezone";
import { ratingLevel } from "@/features/admin/utils/playerDirectory";
import type { LeaderboardMode, RankedPlayer } from "../api/rankingActions";
import { HOT_STREAK_MIN } from "../utils/form";
import { formatPointDiff } from "../utils/leaderboardModes";
import { exportStyleProperties } from "@/lib/imageExport";

interface SharePodiumButtonProps {
  slots: (RankedPlayer | null)[];
  totalPlayers: number;
  mode: LeaderboardMode;
  periodLabel?: string;
  filename: string;
}

const POSTER_PLACES = {
  1: {
    metal: "linear-gradient(135deg, #fff6c2 0%, #f5c84c 38%, #c8961e 72%, #fae291 100%)",
    text: "#4a3000",
    stepBg: "linear-gradient(180deg, rgba(245,200,76,0.34) 0%, rgba(245,200,76,0.08) 70%, rgba(4,24,15,0.2) 100%)",
    stepBorder: "rgba(245,200,76,0.65)",
    stepHeight: 220,
    avatarSize: 164,
    order: 2,
  },
  2: {
    metal: "linear-gradient(135deg, #ffffff 0%, #dbe3ec 38%, #8f9bab 72%, #f1f5f9 100%)",
    text: "#1e293b",
    stepBg: "linear-gradient(180deg, rgba(203,213,225,0.28) 0%, rgba(203,213,225,0.06) 70%, rgba(4,24,15,0.2) 100%)",
    stepBorder: "rgba(203,213,225,0.5)",
    stepHeight: 164,
    avatarSize: 132,
    order: 1,
  },
  3: {
    metal: "linear-gradient(135deg, #ffe0bd 0%, #d98b4a 38%, #8a4b20 72%, #f2b782 100%)",
    text: "#451e06",
    stepBg: "linear-gradient(180deg, rgba(217,139,74,0.3) 0%, rgba(217,139,74,0.07) 70%, rgba(4,24,15,0.2) 100%)",
    stepBorder: "rgba(217,139,74,0.55)",
    stepHeight: 128,
    avatarSize: 132,
    order: 3,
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
  const heading = isMonthly
    ? `${(periodLabel ?? "Monthly").toUpperCase()} PODIUM`
    : "ALL-TIME CLUB PODIUM";
  const description = isMonthly
    ? `Top 3 finishers from ${totalPlayers} active ${totalPlayers === 1 ? "player" : "players"} · Ranked by wins, win rate & point diff`
    : `Official Elo Top 3 across ${totalPlayers} club ${totalPlayers === 1 ? "player" : "players"} · Live ranked standings`;
  const dateStamp = formatPHTDate(new Date(), { month: "short", day: "numeric", year: "numeric" });

  return (
    <div
      style={{
        position: "relative",
        width: "1080px",
        height: "1080px",
        overflow: "hidden",
        color: "#ffffff",
        fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
        background:
          "radial-gradient(58% 48% at 50% 24%, rgba(212,233,56,0.22) 0%, rgba(16,185,129,0.14) 42%, transparent 74%), radial-gradient(45% 40% at 85% 12%, rgba(245,200,76,0.18) 0%, transparent 60%), radial-gradient(50% 45% at 15% 88%, rgba(16,185,129,0.22) 0%, transparent 65%), linear-gradient(160deg, #0a2e1f 0%, #071d16 45%, #050d16 100%)",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: "64px 68px 52px",
        boxSizing: "border-box",
      }}
    >
      {/* Subtle Architectural Pickleball Court Lines */}
      <svg
        viewBox="0 0 1080 1080"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}
      >
        <rect x="34" y="34" width="1012" height="1012" rx="44" stroke="rgba(255,255,255,0.09)" strokeWidth="2" />
        <line x1="34" y1="320" x2="1046" y2="320" stroke="rgba(255,255,255,0.05)" strokeWidth="2" />
        <line x1="34" y1="760" x2="1046" y2="760" stroke="rgba(255,255,255,0.05)" strokeWidth="2" />
        <line x1="540" y1="34" x2="540" y2="320" stroke="rgba(255,255,255,0.05)" strokeWidth="2" />
        <line x1="540" y1="760" x2="540" y2="1046" stroke="rgba(255,255,255,0.05)" strokeWidth="2" />
      </svg>

      {/* Header */}
      <div style={{ position: "relative", zIndex: 2, textAlign: "center" }}>
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "10px",
            padding: "8px 20px",
            borderRadius: "999px",
            border: "1px solid rgba(212,233,56,0.38)",
            background: "rgba(212,233,56,0.12)",
            color: "#d4e938",
            fontSize: "16px",
            fontWeight: 800,
            letterSpacing: "0.18em",
            textTransform: "uppercase",
          }}
        >
          DCTECH PICKLEBALL CLUB
        </div>
        <h1
          style={{
            margin: "20px 0 10px",
            fontSize: "54px",
            fontWeight: 900,
            letterSpacing: "-0.02em",
            lineHeight: 1.05,
            color: "#ffffff",
          }}
        >
          {heading}
        </h1>
        <p
          style={{
            margin: 0,
            fontSize: "21px",
            fontWeight: 500,
            color: "#cbd5e1",
          }}
        >
          {description}
        </p>
      </div>

      {/* Podium Stage (2 · 1 · 3) */}
      <div
        style={{
          position: "relative",
          zIndex: 2,
          display: "grid",
          gridTemplateColumns: "1fr 1.12fr 1fr",
          alignItems: "end",
          gap: "28px",
          marginTop: "24px",
        }}
      >
        {slots.map((player, idx) => {
          const place = (idx + 1) as Place;
          const rank = player?.rank ?? place;
          const look = POSTER_PLACES[Math.min(3, rank) as Place];
          const geometry = POSTER_PLACES[place];
          const name = player ? player.full_name || player.display_name || "Player" : "Open spot";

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
              {/* Finisher */}
              <div style={{ position: "relative", display: "flex", flexDirection: "column", alignItems: "center" }}>
                {place === 1 && (
                  <div
                    style={{
                      position: "absolute",
                      top: "-36px",
                      left: "50%",
                      transform: "translateX(-50%)",
                      width: "300px",
                      height: "300px",
                      background: "radial-gradient(closest-side, rgba(245,200,76,0.34), rgba(212,233,56,0.12) 55%, transparent)",
                      pointerEvents: "none",
                    }}
                  />
                )}
                {rank === 1 && player && (
                  <Crown
                    size={42}
                    strokeWidth={2.2}
                    style={{ color: "#f5c84c", marginBottom: "8px", position: "relative" }}
                  />
                )}

                <div style={{ position: "relative" }}>
                  <div
                    style={{
                      padding: "5px",
                      borderRadius: "999px",
                      background: player ? look.metal : "transparent",
                      border: player ? "none" : `3px dashed ${geometry.stepBorder}`,
                      boxShadow:
                        player && rank === 1
                          ? "0 0 42px rgba(245,200,76,0.48)"
                          : "0 12px 30px rgba(0,0,0,0.4)",
                    }}
                  >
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
                          display: "block",
                          background: "#0f172a",
                        }}
                      />
                    ) : (
                      <div
                        style={{
                          width: `${geometry.avatarSize}px`,
                          height: `${geometry.avatarSize}px`,
                          borderRadius: "999px",
                          background: "#0f172a",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: place === 1 ? "42px" : "34px",
                          fontWeight: 800,
                          color: player ? "#f1f5f9" : "#64748b",
                        }}
                      >
                        {player ? initials(name) : "?"}
                      </div>
                    )}
                  </div>

                  {player && (
                    <div
                      style={{
                        position: "absolute",
                        bottom: "-12px",
                        left: "50%",
                        transform: "translateX(-50%)",
                        minWidth: "44px",
                        height: "44px",
                        padding: "0 12px",
                        borderRadius: "999px",
                        background: look.metal,
                        color: look.text,
                        fontSize: "20px",
                        fontWeight: 900,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        boxShadow: "0 4px 14px rgba(0,0,0,0.45)",
                        border: "3px solid #071d16",
                      }}
                    >
                      #{rank}
                    </div>
                  )}
                </div>

                <div
                  style={{
                    marginTop: "24px",
                    fontSize: place === 1 ? "28px" : "23px",
                    fontWeight: 800,
                    lineHeight: 1.15,
                    color: player ? "#ffffff" : "#94a3b8",
                    maxWidth: "280px",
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
                            fontSize: place === 1 ? "38px" : "30px",
                            fontWeight: 900,
                            color: place === 1 ? "#d4e938" : "#f8fafc",
                            lineHeight: 1.1,
                          }}
                        >
                          {formatRating(player.skill_rating)}
                        </div>
                        <div
                          style={{
                            marginTop: "4px",
                            fontSize: "16px",
                            fontWeight: 600,
                            color: "#94a3b8",
                          }}
                        >
                          {ratingLevel(player.skill_rating)} · {player.games_won}W {player.games_lost}L · {player.win_rate}%
                        </div>
                      </>
                    ) : (
                      <div
                        style={{
                          marginTop: "8px",
                          fontSize: place === 1 ? "20px" : "18px",
                          fontWeight: 700,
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
                          padding: "4px 12px",
                          borderRadius: "999px",
                          border: "1px solid rgba(251,146,60,0.45)",
                          background: "rgba(249,115,22,0.16)",
                          color: "#fdba74",
                          fontSize: "14px",
                          fontWeight: 800,
                        }}
                      >
                        <Flame size={14} />
                        {player.win_streak}W STREAK
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Stepped Block */}
              <div
                style={{
                  marginTop: "22px",
                  width: "100%",
                  height: `${geometry.stepHeight}px`,
                  borderTopLeftRadius: "28px",
                  borderTopRightRadius: "28px",
                  borderTop: `2px solid ${look.stepBorder}`,
                  borderLeft: `2px solid ${look.stepBorder}`,
                  borderRight: `2px solid ${look.stepBorder}`,
                  background: look.stepBg,
                  display: "flex",
                  alignItems: "flex-start",
                  justifyContent: "center",
                  paddingTop: "18px",
                  boxSizing: "border-box",
                }}
              >
                <span
                  style={{
                    fontSize: place === 1 ? "88px" : "68px",
                    fontWeight: 900,
                    lineHeight: 1,
                    backgroundImage: look.metal,
                    WebkitBackgroundClip: "text",
                    backgroundClip: "text",
                    color: "transparent",
                    opacity: player ? 1 : 0.4,
                  }}
                >
                  {rank}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Footer */}
      <div
        style={{
          position: "relative",
          zIndex: 2,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          borderTop: "1px solid rgba(255,255,255,0.12)",
          paddingTop: "20px",
          fontSize: "17px",
          fontWeight: 600,
          color: "#94a3b8",
        }}
      >
        <span>DCTECH Pickleball Club</span>
        <span>Updated {dateStamp} (PHT)</span>
      </div>
    </div>
  );
}

/** Opens a rich preview modal of the 1080×1080 podium poster and exports/shares it as PNG. */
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
        includeStyleProperties: exportStyleProperties(),
      });

      if (preferNativeShare) {
        const res = await fetch(dataUrl);
        const blob = await res.blob();
        const file = new File([blob], filename, { type: "image/png" });
        if (typeof navigator !== "undefined" && navigator.canShare?.({ files: [file] })) {
          try {
            await navigator.share({
              title: mode === "monthly" && periodLabel ? `${periodLabel} Pickleball Podium` : "DCTECH Pickleball Podium",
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
        className="inline-flex h-10 shrink-0 items-center gap-1.5 self-start sm:self-auto rounded-xl border border-white/15 bg-white/10 px-3.5 text-xs font-bold text-white hover:bg-white/15 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-volt"
      >
        <Share2 className="h-3.5 w-3.5" aria-hidden />
        Share podium
      </button>

      <Modal isOpen={isOpen} onClose={() => setIsOpen(false)}>
        <div className="relative w-[min(92vw,440px)] rounded-3xl border border-slate-800 bg-slate-950 p-4 sm:p-5 shadow-2xl space-y-4 cursor-default">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-extrabold text-white">Share podium</h2>
              <p className="text-xs text-slate-400">A square image for group chats and posts</p>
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
          <div className="relative mx-auto aspect-square w-full max-w-[380px] overflow-hidden rounded-2xl border border-slate-800 shadow-lg bg-[#050d16]">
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
              className="flex-1 inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-volt hover:bg-volt-hover text-slate-950 text-xs font-extrabold cursor-pointer disabled:opacity-50 transition-colors"
            >
              {status === "busy" ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                  Making image…
                </>
              ) : status === "done" ? (
                <>
                  <Check className="h-4 w-4" aria-hidden />
                  Saved
                </>
              ) : (
                <>
                  <Download className="h-4 w-4" aria-hidden />
                  Download image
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
