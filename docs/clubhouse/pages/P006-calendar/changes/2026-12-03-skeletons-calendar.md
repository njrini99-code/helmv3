# P006 — Changelog

## 2026-12-03 — The week and the day wait as the time grid; Practice hours as its table and cards

```text
Design package: none (Clubhouse placeholders audit, 3 Dec 2026, items 23 and 24)
PR/commit:      claude/ch-placeholders-skeletons
Contract IDs:   60201 (CH-6401), 60280 (CH-6480), wording only
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `CalendarSkeleton.tsx`: the week and the day are the time grid in its own classes and size
  (`.ch-wk`): the pinned head with the week's legend, the days and the all-day row, then the
  hours' rail beside a column per day, from the calendar's first hour to its last. It was one
  820px block. The month, the list and the phone are unchanged.
- `hours/HoursSkeleton.tsx` and `styles/hours.css`: the head, the week's line, the week's table
  on a desktop (a row a player, the seven days, the week, the days off) or a block a player on
  a phone (switched in CSS: `.ch-hrs-sk-desk`, `.ch-hrs-sk-phone`), then What counted with its
  days' events. It was a 320px block and a 160px one.

### Why

- Clubhouse placeholders audit (owner approved 3 Dec 2026): both pages jumped when they landed.

### Verification

- `screens/calendar/__tests__/time-grid-skeleton.test.tsx` (CH-6401) and
  `screens/calendar/hours/__tests__/hours-skeleton.test.tsx` (CH-6480).
- Screenshots: none taken (no local build); behavior covered by unit tests.
