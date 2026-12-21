import { useState } from "react";
import { cn } from "@/lib/utils";
import type { SessionRankedPlayer } from "../../utils/sessionLeaderboard";
import styles from "./StoryCanvas.module.css";
import { formatPointDiff, playerInitials, playerName, plural, type StoryData } from "./storyData";
import { storyFontVariables } from "./storyFonts";
import type { StoryTheme } from "./storyThemes";

interface StoryCanvasProps {
  theme: StoryTheme;
  data: StoryData;
  sessionTitle: string;
  formattedDate: string;
}

const BARCODE = [8, 4, 12, 4, 8, 4, 12, 8, 4, 8, 4, 12];

/** The player's profile photo, or their initials when they have none or it can't load. */
export function Avatar({ player, className }: { player: SessionRankedPlayer; className?: string }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const url = player.avatar_url;
  return (
    <span className={cn(styles.avatar, className)}>
      {url && url !== failedUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" crossOrigin="anonymous" onError={() => setFailedUrl(url)} />
      ) : (
        <span>{playerInitials(playerName(player))}</span>
      )}
    </span>
  );
}

export function StoryFooter({ theme, sessionTitle }: { theme: StoryTheme; sessionTitle: string }) {
  return (
    <div>
      {theme.id === "courtPass" && (
        <div className={styles.perforation}>
          <span className={styles.notch} />
          <span className={styles.notch} />
        </div>
      )}
      <div className={cn(styles.line, styles.footer)}>
        <span className={cn(styles.handle, styles.clip)}>@{sessionTitle}</span>
        {theme.id === "racquetClub" ? (
          <span className={styles.seal}>PB</span>
        ) : theme.id === "courtPass" ? (
          <span className={styles.barcode}>
            {BARCODE.map((width, i) => <i key={i} style={{ width }} />)}
          </span>
        ) : (
          <span className={styles.brand}>DCTECH</span>
        )}
      </div>
    </div>
  );
}

/** The 1080x1920 (9:16) share image for Instagram Stories and Facebook My Day. */
export function StoryCanvas({ theme, data, sessionTitle, formattedDate }: StoryCanvasProps) {
  const { champions, others, isEmpty, remainingCount, showPointDiff } = data;
  const isTied = champions.length > 1;
  const score = (p: SessionRankedPlayer) => `${p.games_won}–${p.games_lost}`;
  const diff = (p: SessionRankedPlayer) => (showPointDiff ? `, ${formatPointDiff(p.point_diff)}` : "");
  const rowStat = (p: SessionRankedPlayer) =>
    `${p.win_rate}%${theme.stackedStat ? " win" : ""}${theme.rowDiff ? diff(p) : ""}`;

  return (
    <div className={cn(styles.story, styles[theme.id], isTied && styles.tied, storyFontVariables)}>
      {theme.background}
      <div className={styles.content}>
        <div className={styles.header}>
          <div className={cn(styles.line, styles.meta)}>
            <span className={styles.tag}>{isEmpty ? theme.empty.tag : theme.tag}</span>
            <span className={styles.date}>{formattedDate}</span>
          </div>
          <div className={styles.title}>{isEmpty ? theme.empty.title : theme.title}</div>
          {!isEmpty && (
            <div className={styles.summary}>
              {plural(data.totalPlayers, "player")}, {plural(data.totalGames, "game")}
            </div>
          )}
        </div>

        {isEmpty ? (
          <div className={styles.empty}>
            <div className={styles.emptyTitle}>{theme.empty.headline}</div>
            <div className={styles.emptyNote}>{theme.empty.note}</div>
          </div>
        ) : (
          <div>
            <div className={styles.champion}>
              {theme.id === "nightCourt" && !isTied && <span className={styles.watermark}>01</span>}
              <div className={styles.label}>{isTied ? theme.tiedLabel : theme.championLabel}</div>
              {champions.map((p) => (
                <div key={p.id} className={cn(styles.line, styles.championLine)}>
                  <Avatar player={p} />
                  <div className={styles.grow}>
                    <div className={cn(styles.championName, styles.clip)}>{playerName(p)}</div>
                    <div className={styles.championStat}>
                      {p.win_rate}% win{diff(p)}
                    </div>
                  </div>
                  <span className={styles.score}>{score(p)}</span>
                </div>
              ))}
            </div>

            {others.length > 0 && (
              <div className={styles.rows}>
                {others.map((p) => (
                  <div key={p.id} className={cn(styles.line, styles.row)}>
                    <span className={styles.rank}>{theme.padRank ? String(p.rank).padStart(2, "0") : p.rank}</span>
                    <Avatar player={p} className={styles.rowAvatar} />
                    <div className={styles.grow}>
                      <div className={cn(styles.rowName, styles.clip)}>{playerName(p)}</div>
                      {theme.stackedStat && <div className={styles.rowStat}>{rowStat(p)}</div>}
                    </div>
                    {!theme.stackedStat && <span className={styles.rowStat}>{rowStat(p)}</span>}
                    <span className={styles.rowScore}>{score(p)}</span>
                  </div>
                ))}
              </div>
            )}

            {remainingCount > 0 && <div className={styles.more}>+ {plural(remainingCount, "more player")}</div>}
          </div>
        )}

        <StoryFooter theme={theme} sessionTitle={sessionTitle} />
      </div>
    </div>
  );
}
