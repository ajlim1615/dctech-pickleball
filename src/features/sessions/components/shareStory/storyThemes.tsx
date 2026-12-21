import type { ReactNode } from "react";
import { ArcadeBackground, CourtLines, FiestaBackground, SunsetBackground } from "./storyBackgrounds";

/** Each id is also the theme's class name in StoryCanvas.module.css. */
export type StoryThemeId = "nightCourt" | "racquetClub" | "courtPass" | "goldenHour" | "fiesta" | "arcade";

export interface StoryTheme {
  id: StoryThemeId;
  name: string;
  /** Background, then two accent colours, for the picker. */
  swatch: [string, string, string];
  background: ReactNode;
  tag: string;
  title: ReactNode;
  championLabel: string;
  tiedLabel: string;
  empty: { tag: string; title: ReactNode; headline: ReactNode; note: string };
  /** On the smaller rows, put the stat under the name instead of beside it. */
  stackedStat?: boolean;
  /** Point difference on the smaller rows too. */
  rowDiff?: boolean;
  /** Pad ranks to two digits. */
  padRank?: boolean;
}

export const STORY_THEMES: StoryTheme[] = [
  {
    id: "nightCourt",
    name: "Night Court",
    swatch: ["#0b1017", "#ffffff", "#d4e938"],
    background: <CourtLines color="#ffffff16" />,
    tag: "SESSION RECAP",
    title: <>OPEN PLAY<br /><span>STANDINGS</span></>,
    championLabel: "★ SESSION MVP",
    tiedLabel: "★ SESSION MVPS",
    empty: {
      tag: "TODAY",
      title: <>OPEN PLAY<br /><span>IS ON</span></>,
      headline: <>COURTS ARE<br /><span>WARMING UP</span></>,
      note: "First serve is coming. See you on court.",
    },
    stackedStat: true,
    rowDiff: true,
    padRank: true,
  },
  {
    id: "racquetClub",
    name: "Racquet Club",
    swatch: ["#f4efe4", "#0e3824", "#d4e938"],
    background: <CourtLines color="#0e382426" />,
    tag: "SCORESHEET",
    title: <>Pickleball<br /><span>Standings</span></>,
    championLabel: "CHAMPION",
    tiedLabel: "JOINT CHAMPIONS",
    empty: {
      tag: "TODAY",
      title: <>Pickleball<br /><span>Open Play</span></>,
      headline: <>Awaiting<br /><span>first serve</span></>,
      note: "Check in and grab a paddle.",
    },
    rowDiff: true,
  },
  {
    id: "courtPass",
    name: "Court Pass",
    swatch: ["#164e87", "#ffffff", "#d4e938"],
    background: <CourtLines color="#ffffff16" />,
    tag: "COURT PASS",
    title: "SESSION RESULTS",
    championLabel: "#1 COURT CHAMPION",
    tiedLabel: "#1 COURT CHAMPIONS",
    empty: {
      tag: "COURT PASS",
      title: "GAME DAY",
      headline: <>FIRST<br />SERVE<br />SOON</>,
      note: "See you on court.",
    },
    padRank: true,
  },
  {
    id: "goldenHour",
    name: "Golden Hour",
    swatch: ["#f0624f", "#ffe680", "#43103f"],
    background: <SunsetBackground />,
    tag: "Session recap",
    title: <>Open Play<br />standings</>,
    championLabel: "Champion",
    tiedLabel: "Champions",
    empty: {
      tag: "Today",
      title: <>Open<br />Play</>,
      headline: <>First serve<br />is close</>,
      note: "Bring a paddle and a partner.",
    },
  },
  {
    // Cebuano/Bisaya wording, at the club's request.
    id: "fiesta",
    name: "Fiesta",
    swatch: ["#ffc928", "#d81f2f", "#2456c7"],
    background: <FiestaBackground />,
    tag: "Open Play",
    title: "Daog!",
    championLabel: "Kampeon",
    tiedLabel: "Mga kampeon",
    empty: {
      tag: "Today",
      title: "Dali!",
      headline: <>Dula<br />ta!</>,
      note: "Hapit na ang first serve.",
    },
  },
  {
    id: "arcade",
    name: "Arcade",
    swatch: ["#0b0724", "#54e0ff", "#e0297c"],
    background: <ArcadeBackground />,
    tag: "Open Play",
    title: <>HIGH<br />SCORES</>,
    championLabel: "1ST PLACE",
    tiedLabel: "TIED FOR 1ST",
    empty: {
      tag: "Today",
      title: <>OPEN<br />PLAY</>,
      headline: <>READY<br />PLAYER?</>,
      note: "Grab a paddle to start",
    },
  },
];
