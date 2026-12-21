import { cn } from "@/lib/utils";
import type { SessionRankedPlayer } from "../../utils/sessionLeaderboard";
import styles from "./StoryCanvas.module.css";
import { BallHoles } from "./storyBackgrounds";
import { buildPersonalStory, playerName, splitName } from "./storyData";
import { storyFontVariables } from "./storyFonts";
import { Avatar, StoryFooter } from "./StoryCanvas";
import type { StoryTheme } from "./storyThemes";

interface PersonalStoryCanvasProps {
  theme: StoryTheme;
  player: SessionRankedPlayer;
  rankings: SessionRankedPlayer[];
  sessionTitle: string;
  formattedDate: string;
}

const TEXT_WIDTH = 936;
const CARD_WIDTH = 840;

/** Largest size (px) that fits the text, given the font's average letter width in ems. */
function fitSize(length: number, letterWidth: number, width: number, max: number) {
  return Math.floor(Math.min(max, width / (length * letterWidth)));
}

/** One ball per game: solid for a win, an empty ring for a loss. */
function GameBalls({ wins, losses, colors }: { wins: number; losses: number; colors: [string, string] }) {
  const total = wins + losses;
  const perRow = total > 10 ? Math.ceil(total / 2) : total;
  const gap = 14;
  const size = Math.min(100, Math.floor((CARD_WIDTH - gap * (perRow - 1)) / perRow));
  return (
    <div className={styles.balls} style={{ gap, width: perRow * size + (perRow - 1) * gap }}>
      {Array.from({ length: total }, (_, i) => (
        <svg key={i} width={size} height={size} viewBox="0 0 100 100" fill="none" aria-hidden="true">
          {i < wins ? (
            <>
              <circle cx="50" cy="50" r="50" fill={colors[0]} />
              <BallHoles cx={50} cy={50} r={50} color={colors[1]} />
            </>
          ) : (
            <circle cx="50" cy="50" r="46" stroke="currentColor" strokeWidth="6" opacity="0.6" />
          )}
        </svg>
      ))}
    </div>
  );
}

/** One player's own 1080x1920 share image. */
export function PersonalStoryCanvas({
  theme,
  player,
  rankings,
  sessionTitle,
  formattedDate,
}: PersonalStoryCanvasProps) {
  const { personal } = theme;
  const story = buildPersonalStory(player, rankings);
  const name = playerName(player);
  const lines = splitName(personal.uppercase ? name.toUpperCase() : name);
  const nameSize = fitSize(Math.max(...lines.map((line) => line.length)), personal.nameWidth, TEXT_WIDTH, personal.nameMax);
  const heroSize = fitSize(story.hero.length, personal.heroWidth, CARD_WIDTH, 340);

  return (
    <div className={cn(styles.story, styles[theme.id], styles.personal, storyFontVariables)}>
      {theme.background}
      <div className={styles.content}>
        <div className={styles.header}>
          <div className={cn(styles.line, styles.meta)}>
            <span className={styles.tag}>{personal.tag}</span>
            <span className={styles.date}>{formattedDate}</span>
          </div>
          <div className={cn(styles.line, styles.who)}>
            <Avatar player={player} className={styles.bigAvatar} />
            {story.place && (
              <div className={styles.place}>
                <div className={styles.placeBig}>{story.place.big}</div>
                <div>{story.place.small}</div>
              </div>
            )}
          </div>
          <div className={styles.title} style={{ fontSize: nameSize }}>
            {lines.map((line) => <div key={line} className={styles.nameLine}>{line}</div>)}
          </div>
        </div>

        <div className={styles.champion}>
          <div className={cn(styles.score, styles.hero)} style={{ fontSize: heroSize }}>{story.hero}</div>
          <GameBalls wins={story.wins} losses={story.losses} colors={personal.ball} />
          <div className={cn(styles.championStat, styles.heroStat)}>{story.stat}</div>
        </div>

        <StoryFooter theme={theme} sessionTitle={sessionTitle} />
      </div>
    </div>
  );
}
