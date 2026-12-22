# iPhone guidelines, Allo font, solid icons (web app only)

Intent: the installed web app should feel right on iPhone/iPad and have more personality.
Non-goals: redesign, colour changes, tablet desk app, share-story fonts, home-screen app icon.

## Approaches
- Icons: (a) own solid SVG set, same names as before, imports swapped. Chosen: custom look, small diff.
  (b) another solid library: not custom. (c) CSS-filling the outline icons: looks broken.
- Font: (a) full variable Allo from the `allo-font` package, roundness per role. Chosen.
  (b) single-roundness file: smaller, but roles look alike.

## Design
- Font: titles and court names ROND 100; body 50; numbers (`font-mono`) ROND 0, tabular, slashed zero; small notes oblique.
- iPhone: min text 11px; 16px form fields and 44px hit areas on touch; viewport-fit=cover with safe areas;
  status bar colour follows the in-app theme; honour Reduce Motion.
- No sparkle icons, ever. Replace each with a symbol that fits its meaning.
