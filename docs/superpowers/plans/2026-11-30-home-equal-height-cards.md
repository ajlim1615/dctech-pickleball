# Home Standby Equal-Height Cards Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the **Upcoming Open Play Sessions** card and the **Top Players** card on the Home standby view match heights down to the pixel on desktop (`lg:`) with zero dead whitespace in either card, while keeping **Top Players** internally scrollable.

**Architecture:** Use pure CSS Grid height anchoring on `lg:` viewports — let the left 2-column card (**Upcoming Open Play Sessions**) define the natural grid row height (with a safe `lg:min-h-[420px]` floor for the 0-session empty state), and anchor the right 1-column **Top Players** wrapper with `lg:relative` + `lg:absolute lg:inset-0` on the card itself. Inside `TopPlayersWidget`, `flex flex-col` + `flex-1 min-h-0 overflow-y-auto` makes the Top 10 list fill the exact remaining vertical space between the header and footer CTA button. On mobile (`< lg`), `TopPlayersWidget` remains in normal document flow with `max-h-[420px] overflow-y-auto` on the list.

**Tech Stack:** Next.js 16, React 19, Tailwind CSS v4, TypeScript.

**Spec:** Conversation of 2026-11-30 — "the Top Players and Upcoming Open Play Sessions should be the same height" with a scrollable Top Players list and no empty dead space in either card.

## Global Constraints

- Pure CSS layout — no `ResizeObserver`, `useEffect` height syncing, or layout-shift-inducing JS measurements.
- Must work cleanly across mobile (`< lg`, stacked single column) and desktop (`lg:`, 3-column split).
- Must not break or collapse `TopPlayersWidget` when `upcomingSessions.length === 0`.

## Review Focus

1. **Zero upcoming sessions (`upcomingSessions.length === 0`):** Without a minimum height floor on the grid/left column, an `lg:absolute lg:inset-0` right card could get squished shorter than its header + CTA. Guarded with `lg:min-h-[420px]` on the left card.
2. **Mobile stacked layout (`< lg`):** Absolute positioning must be strictly scoped to `lg:` (`lg:absolute lg:inset-0`); on `< lg` the card must stay in normal flow (`relative`) with `max-h-[420px] lg:max-h-none` on the scrollable list so it never overlaps sibling sections.
3. **Scrollable list inside flex column:** The scrollable container inside `TopPlayersWidget` must include `min-h-0` alongside `flex-1 overflow-y-auto` so flexbox allows it to shrink and scroll instead of overflowing the card.
4. **Few ranked players (0–2 players):** When Top Players has fewer rows than the card height, the CTA button stays pinned cleanly at the bottom via `flex flex-col` + `flex-1`.
5. **Switching All-Time ↔ Monthly tab in `TopPlayersWidget`:** Card height must stay locked to the Upcoming Sessions card without any jump when switching tabs.

---

### Task 1: Pure-CSS equal-height grid anchoring for Home standby cards

**Files:**
- Modify: `src/app/page.tsx:360-364` and `src/app/page.tsx:500-510`
- Modify: `src/features/rankings/components/TopPlayersWidget.tsx:35-102`

**Interfaces:**
- Consumes: existing `TopPlayersWidgetProps` (unchanged).
- Produces:
  - In `src/app/page.tsx`: parent grid uses `grid grid-cols-1 lg:grid-cols-3 gap-6` (removing `lg:items-start`); left card adds `lg:min-h-[420px] flex flex-col`; right column wraps `<TopPlayersWidget />` in `<div className="lg:relative">`.
  - In `src/features/rankings/components/TopPlayersWidget.tsx`: root card uses `lg:absolute lg:inset-0 flex flex-col` (removing `justify-between` dependency) and the scrollable list uses `space-y-2 flex-1 min-h-0 max-h-[420px] lg:max-h-none overflow-y-auto pr-1`.

- [ ] **Step 1: Update the standby 3-column grid in `src/app/page.tsx`**

- On line 361, change `grid grid-cols-1 lg:grid-cols-3 lg:items-start gap-6` to `grid grid-cols-1 lg:grid-cols-3 gap-6`.
- On line 363 (Upcoming Open Play Sessions card), add `lg:min-h-[420px]` so the row never collapses below 420px when 0 sessions are scheduled.
- Wrap `<TopPlayersWidget ... />` in `<div className="lg:relative">` so the `lg:absolute lg:inset-0` card inside anchors to the exact height of the grid cell.

- [ ] **Step 2: Update `TopPlayersWidget.tsx` root and list flex classes**

- On the root `<div>` of `TopPlayersWidget`, add `lg:absolute lg:inset-0` so on `lg:` it fills the grid cell's exact height without pushing the grid row taller.
- On the player list container, change `space-y-2 flex-1 max-h-[390px] overflow-y-auto pr-1` to `space-y-2 flex-1 min-h-0 max-h-[420px] lg:max-h-none overflow-y-auto pr-1`.

- [ ] **Step 3: Verify TypeScript and production build**

Run: `npx tsc --noEmit && npm run build`
Expected: Both exit with code 0.

- [ ] **Step 4: Commit**

```bash
git add src/app/page.tsx src/features/rankings/components/TopPlayersWidget.tsx
git commit -m "fix(home): lock Top Players card height to Upcoming Sessions via pure CSS grid anchoring"
```
