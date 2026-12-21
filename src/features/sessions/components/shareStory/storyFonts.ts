import {
  Barlow_Condensed,
  Chango,
  Instrument_Serif,
  JetBrains_Mono,
  Plus_Jakarta_Sans,
  Press_Start_2P,
  Unbounded,
  VT323,
} from "next/font/google";

/*
 * Display fonts for the share images. None are preloaded: the browser fetches
 * one only when a theme using it is on screen, so the rest of the app pays nothing.
 */
const barlow = Barlow_Condensed({ weight: "900", style: ["normal", "italic"], preload: false, variable: "--story-barlow" });
const instrument = Instrument_Serif({ weight: "400", style: ["normal", "italic"], preload: false, variable: "--story-instrument" });
const mono = JetBrains_Mono({ weight: "700", preload: false, variable: "--story-mono" });
const jakarta = Plus_Jakarta_Sans({ weight: ["700", "800"], preload: false, variable: "--story-jakarta" });
const unbounded = Unbounded({ weight: ["800", "900"], preload: false, variable: "--story-unbounded" });
const chango = Chango({ weight: "400", preload: false, variable: "--story-chango" });
const pressStart = Press_Start_2P({ weight: "400", preload: false, variable: "--story-press-start" });
const vt323 = VT323({ weight: "400", preload: false, variable: "--story-vt323" });

export const storyFontVariables = [barlow, instrument, mono, jakarta, unbounded, chango, pressStart, vt323]
  .map((font) => font.variable)
  .join(" ");
