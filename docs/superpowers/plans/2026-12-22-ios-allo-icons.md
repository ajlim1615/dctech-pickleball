# Plan (spec: ../specs/2026-12-22-ios-allo-icons-design.md)
1. Solid icon set `src/components/ui/icons.tsx` (test: no lucide import and no sparkle icon in src; every import resolves).
2. Allo: add `allo-font`, drop Geist, set roles in globals.css.
3. iPhone rules: viewport, theme colour sync, safe areas, text/field/hit-area sizes, reduced motion.
4. Tests, lint, build, then screenshots at iPhone size in light and dark. No push.
