# P006 — Changelog

## 2026-12-05 — The loaded window holds the neighbouring months, so stepping stays local

```text
Design package: none (owner: tab and toggle transitions on Calendar feel like "jumpiness", 5 Dec 2026)
PR/commit:      agent/contrast-and-motion follow-up
Contract IDs:   60302 (STEPS_INSIDE_THE_WINDOW_STAY_LOCAL)
Actions:        none
Data impact:    the events read covers about twice as many days; no schema or policy change
Held items:     none
```

### Changed

- `data/calendar.ts` `windowFor`: the window is the anchor's month grid with 42 days either side. It was the grid
  padded 14 days back and 42 forward. Simulated with the Calendar's own in-range rule over twelve steps from four
  start dates: month view read again on every Prev and Next (12 of 12 in both directions, 11 of 12 once), and week
  view going back read again on 2 or 3 of 12 steps (1 of 12 forward). Each read is a route push and a dimmed page. Now
  the grids of the month before and after, and six weeks either way, are inside the window, so those steps are
  answered from what is loaded (CONTRACT 60302 already said so; month view never met it).
- The window is a strict superset of the old one in both directions. Events are paged by `fetchAllRowsResult`, so
  the wider read cannot silently drop rows; trips stay capped at 100 in a window of about 17 weeks.
- `data/__tests__/calendar-window.test.ts`: for every day of a year, the window is the grid plus 42 days either side
  and holds the grids of the month before and after and six weeks either way. It fails on the old window.
- `__tests__/calendar-parity.test.tsx`, `data/__tests__/calendar-player-plan-window.test.ts`: the pinned bounds moved
  with the window (a run past the window now starts on 11 December; the March plan window ends before 1 June).

### Why

- Month view's Prev and Next refetched and dimmed on every tap. After a fetch the window re-centres on the new month,
  so month stepping never got a free step.

### Cost

- First paint and a refetch read about twice as many days of events, attendance and plans. Not measured. To revert,
  restore the grid padded 14 back and 42 forward in `windowFor` and the pinned bounds in the two tests.

### Verification

- `npm run test:file` on `__tests__`, `screens/calendar` and `data`: 582 files pass.
- Not seen on a screen (owner's code-only rule this session).
