"use client";

import { useRef, useState } from "react";
import {
  Share2,
  Download,
  Check,
  X,
} from "@/components/ui/icons";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { formatPHTDate } from "@/lib/timezone";
import { exportStyleProperties } from "@/lib/imageExport";
import { cn } from "@/lib/utils";
import type { SessionRankedPlayer } from "../utils/sessionLeaderboard";
import { StoryCanvas } from "./shareStory/StoryCanvas";
import { PersonalStoryCanvas } from "./shareStory/PersonalStoryCanvas";
import { buildPersonalStory, buildStoryData, playerName } from "./shareStory/storyData";
import { STORY_THEMES, type StoryThemeId } from "./shareStory/storyThemes";

interface ShareLeaderboardModalProps {
  isOpen?: boolean;
  onClose: () => void;
  rankings: SessionRankedPlayer[];
  sessionTitle: string;
  totalGames: number;
  /** When the session was played, printed on the image. Defaults to today. */
  sessionDate?: string | null;
  /** The signed-in player, who gets a card of their own if they played. */
  viewerId?: string;
  /** Admins can make a card for anyone who played. */
  isAdmin?: boolean;
}

const THEME_STORAGE_KEY = "share-story-theme";

/** The theme this person used last, or the first one. */
function readSavedTheme(): StoryThemeId {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    const match = STORY_THEMES.find((t) => t.id === saved);
    if (match) return match.id;
  } catch {
    // Server render, or storage blocked: use the default.
  }
  return STORY_THEMES[0].id;
}

export function ShareLeaderboardModal({
  isOpen = true,
  onClose,
  rankings = [],
  sessionTitle = "Open Play Session",
  totalGames = 0,
  sessionDate,
  viewerId,
  isAdmin = false,
}: ShareLeaderboardModalProps) {
  const exportRef = useRef<HTMLDivElement>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [themeId, setThemeId] = useState<StoryThemeId>(readSavedTheme);
  const [view, setView] = useState<"standings" | "personal">("standings");
  const [pickedId, setPickedId] = useState<string | null>(null);

  if (isOpen === false) return null;

  const theme = STORY_THEMES.find((t) => t.id === themeId) ?? STORY_THEMES[0];
  const data = buildStoryData(rankings, totalGames);
  const { totalPlayers, totalGames: effectiveTotalGames, remainingCount } = data;
  const topPlayers = [...data.champions, ...data.others];

  // Players get their own card; admins can pick anyone who played.
  const cardPlayers = rankings.filter((p) => p.games_played > 0 && (isAdmin || p.id === viewerId));
  const cardPlayer =
    cardPlayers.find((p) => p.id === pickedId) ?? cardPlayers.find((p) => p.id === viewerId) ?? cardPlayers[0];
  const personal = view === "personal" ? cardPlayer : undefined;
  const isOwnCard = cardPlayer?.id === viewerId;

  function chooseTheme(id: StoryThemeId) {
    setThemeId(id);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, id);
    } catch {
      // Storage blocked: the choice still applies until the window closes.
    }
  }

  const formattedDate = formatPHTDate(sessionDate || new Date(), {
    weekday: "short",
    month: "short",
    day: "numeric",
  });

  async function renderStoryPngBlob(): Promise<{ blob: Blob; filename: string } | null> {
    if (!exportRef.current) return null;
    const { toPng } = await import("html-to-image");
    const options = {
      cacheBust: true,
      pixelRatio: 1,
      width: 1080,
      height: 1920,
      includeStyleProperties: exportStyleProperties(),
    };
    // Theme fonts load on demand; wait so a quick tap can't export fallback letters.
    await document.fonts.ready;
    // Safari can draw its first pass before embedded fonts and photos are decoded.
    if (/^((?!chrome|android).)*safari/i.test(navigator.userAgent)) await toPng(exportRef.current, options);
    const dataUrl = await toPng(exportRef.current, options);
    const blob = await (await fetch(dataUrl)).blob();
    const safeTitle = sessionTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "leaderboard";
    const kind = personal ? "my-game" : "session-results";
    return { blob, filename: `${kind}-${theme.id.toLowerCase()}-${safeTitle}.png` };
  }

  async function handleDownloadImage() {
    if (!exportRef.current) return;
    try {
      setIsDownloading(true);
      const rendered = await renderStoryPngBlob();
      if (!rendered) return;
      const { blob, filename } = rendered;

      // iOS Safari / PWAs don't save <a download> to Photos; the native share sheet has "Save image".
      const isIOS =
        /iPad|iPhone|iPod/.test(navigator.userAgent) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      if (isIOS && navigator.share) {
        const file = new File([blob], filename, { type: "image/png" });
        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({ title: `${sessionTitle} Leaderboard`, files: [file] });
          return;
        }
      }

      const objectUrl = URL.createObjectURL(blob);
      if ("download" in HTMLAnchorElement.prototype) {
        const link = document.createElement("a");
        link.href = objectUrl;
        link.download = filename;
        link.style.display = "none";
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      } else {
        window.open(objectUrl, "_blank", "noopener,noreferrer");
      }
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (err: any) {
      if (err?.name === "AbortError") return;
      console.error("Error generating image:", err);
      alert("The image couldn't be saved. Try Share or Copy instead.");
    } finally {
      setIsDownloading(false);
    }
  }

  function standingsText() {
    let shareText = `🏆 ${sessionTitle} Results\n📅 ${formattedDate}\n👥 ${totalPlayers} Players • 🏓 ${effectiveTotalGames} Games\n\n`;
    topPlayers.forEach((p, idx) => {
      const rankNo = p.rank || idx + 1;
      const medals = ["🥇", "🥈", "🥉"];
      shareText += `${medals[rankNo - 1] || `${rankNo}.`} ${p.full_name || p.display_name}: ${p.games_won}W/${p.games_played}G (${p.win_rate}%)\n`;
    });
    if (remainingCount > 0) {
      shareText += `\n+ ${remainingCount} more players\n`;
    }
    return shareText;
  }

  function personalText(player: SessionRankedPlayer) {
    const { hero, stat, place } = buildPersonalStory(player, rankings);
    const who = isOwnCard ? "My game" : playerName(player);
    const record = player.games_won > 0 ? `${hero}, ${stat}` : `${hero} ${stat}`;
    return `🏓 ${who} at ${sessionTitle}\n📅 ${formattedDate}\n${record}${place ? `\n${place.big} ${place.small}` : ""}\n`;
  }

  async function handleShare() {
    const shareText = personal ? personalText(personal) : standingsText();
    const shareTitle = personal ? `${playerName(personal)} at ${sessionTitle}` : `${sessionTitle} Leaderboard`;

    if (navigator.share && exportRef.current) {
      try {
        setIsDownloading(true);
        const rendered = await renderStoryPngBlob();
        const file = rendered
          ? new File([rendered.blob], rendered.filename, { type: "image/png" })
          : null;

        if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: shareTitle,
            text: shareText,
            files: [file],
          });
          setIsDownloading(false);
          return;
        } else {
          await navigator.share({
            title: shareTitle,
            text: shareText,
            url: window.location.href,
          });
          setIsDownloading(false);
          return;
        }
      } catch (e: any) {
        if (e.name !== "AbortError") {
          console.warn("Native share failed, copying to clipboard instead.", e);
        }
      } finally {
        setIsDownloading(false);
      }
    }

    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch (e) {
      alert("This browser can't share. Save the image instead.");
    }
  }

  const shared = { theme, sessionTitle, formattedDate };
  const story = personal ? (
    <PersonalStoryCanvas {...shared} player={personal} rankings={rankings} />
  ) : (
    <StoryCanvas {...shared} data={data} />
  );

  return (
    <Modal isOpen={isOpen} onClose={onClose}>
      <div className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-5 shadow-2xl relative my-auto cursor-default">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div>
            <h2 className="text-xl font-extrabold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              {!personal ? "Share standings" : isOwnCard ? "Share my game" : "Share player card"}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              A tall image, sized for stories
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Whole session, or one player's own card */}
        {cardPlayer && (
          <div className="space-y-3">
            <div role="group" aria-label="What to share" className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
              {(["standings", "personal"] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={view === option}
                  disabled={isDownloading}
                  onClick={() => setView(option)}
                  className={cn(
                    "rounded-lg py-2 text-sm font-bold transition-colors cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-emerald-600",
                    view === option
                      ? "bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm"
                      : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  )}
                >
                  {option === "standings" ? "Standings" : isAdmin ? "Player card" : "My game"}
                </button>
              ))}
            </div>
            {personal && cardPlayers.length > 1 && (
              <label className="flex items-center gap-3 text-sm font-bold text-slate-700 dark:text-slate-200">
                Player
                <select
                  value={personal.id}
                  disabled={isDownloading}
                  onChange={(e) => setPickedId(e.target.value)}
                  className="min-w-0 flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-base sm:text-sm font-semibold text-slate-900 dark:text-white"
                >
                  {cardPlayers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {playerName(p)}
                      {p.id === viewerId ? " (you)" : ""}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        )}

        {/* Scaled 9:16 Story Preview */}
        <div className="flex justify-center">
          <div
            className="relative overflow-hidden rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700 select-none"
            style={{ width: "243px", height: "432px" }}
          >
            <div
              style={{
                width: "1080px",
                height: "1920px",
                transform: "scale(0.225)",
                transformOrigin: "top left",
              }}
            >
              {story}
            </div>
          </div>
        </div>

        {/* Theme picker */}
        <div role="group" aria-label="Image theme" className="grid grid-cols-3 gap-2">
          {STORY_THEMES.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={t.id === theme.id}
              disabled={isDownloading}
              onClick={() => chooseTheme(t.id)}
              className={cn(
                "flex flex-col items-center gap-1.5 rounded-xl border-2 px-1 py-2 text-xs font-bold transition-colors cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600",
                t.id === theme.id
                  ? "border-emerald-600 dark:border-[#d4e938] text-slate-900 dark:text-white"
                  : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-400"
              )}
            >
              <span aria-hidden="true" className="flex h-6 w-14 overflow-hidden rounded-md border border-black/10 dark:border-white/15">
                {t.swatch.map((color, i) => (
                  <span key={color} className={i === 0 ? "flex-[2]" : "flex-1"} style={{ background: color }} />
                ))}
              </span>
              {t.name}
            </button>
          ))}
        </div>

        {/* Offscreen Full-Res 1080x1920 Export Target */}
        <div
          aria-hidden="true"
          style={{
            position: "fixed",
            left: "-99999px",
            top: 0,
            width: "1080px",
            height: "1920px",
            pointerEvents: "none",
            opacity: 1,
          }}
        >
          <div ref={exportRef}>
            {story}
          </div>
        </div>

        {/* Modal Buttons */}
        <div className="space-y-2 pt-1">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="volt"
              onClick={handleShare}
              disabled={isDownloading}
              className="flex-1 font-bold py-5 rounded-2xl text-sm shadow-md flex items-center justify-center gap-2 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-emerald-200" />
                  Copied
                </>
              ) : (
                <>
                  <Share2 className="h-4 w-4" />
                  Share
                </>
              )}
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={handleDownloadImage}
              disabled={isDownloading}
              className="flex-1 py-5 rounded-2xl text-sm font-bold border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 shadow-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              <Download className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
              {isDownloading ? "Saving..." : "Save image"}
            </Button>
          </div>

          <Button
            type="button"
            variant="ghost"
            onClick={onClose}
            className="w-full py-4 rounded-2xl text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 font-semibold"
          >
            Close
          </Button>
        </div>
      </div>
    </Modal>
  );
}
