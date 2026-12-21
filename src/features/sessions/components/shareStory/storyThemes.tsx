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
  /** The one-player card. */
  personal: {
    tag: string;
    uppercase?: boolean;
    /** Average letter widths in ems, used to fit the name and record to the image. */
    nameWidth: number;
    heroWidth: number;
    nameMax: number;
    /** Ball colour and hole colour. */
    ball: [string, string];
  };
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
    personal: { tag: "MY GAME", uppercase: true, nameWidth: 0.5, heroWidth: 0.52, nameMax: 172, ball: ["#d4e938", "#4d5710"] },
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
    personal: { tag: "MY GAME", nameWidth: 0.43, heroWidth: 0.5, nameMax: 158, ball: ["#d4e938", "#0e3824"] },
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
    personal: { tag: "MY GAME", uppercase: true, nameWidth: 0.52, heroWidth: 0.52, nameMax: 160, ball: ["#091526", "#d4e938"] },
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
    personal: { tag: "My game", nameWidth: 0.76, heroWidth: 0.88, nameMax: 124, ball: ["#ff6b4a", "#a32c1c"] },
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
    personal: { tag: "Akong dula", nameWidth: 0.78, heroWidth: 0.88, nameMax: 144, ball: ["#ffd84a", "#a8131f"] },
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
    personal: { tag: "My game", uppercase: true, nameWidth: 1.02, heroWidth: 1.02, nameMax: 116, ball: ["#d4ff3c", "#4d5710"] },
  },
];
