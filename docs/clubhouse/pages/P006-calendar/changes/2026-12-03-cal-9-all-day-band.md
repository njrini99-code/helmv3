# P006 — Changelog

## 2026-12-03 — Calendar: all-day and multi-day events sit in a band above the day's times (CAL-9 A)

```text
Design package: Calendar design options 2026-12-03 (tab-p006-calendar.json), CAL-9 option A, owner pick (amends D-22)
PR/commit:      agent/calendar-picks
Contract IDs:   61901 (section 19 prose)
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `screens/calendar/model.ts`: `inBand` (an all-day item, or a whole middle day of a timed run; a run's first and last
  days keep their times) and `runDay` ("Day 2 of 3" from `e.span`, in team days).
- `CalendarPhone.tsx` (DayPage): a band under the day's heading with those rows, one 44px row each: type dot, title,
  "Day 2 of 3" (or "All day"), or a player's Reply or Cancelled in its place; the same tap and peek to the sheet; not
  draggable. The timed list below starts at the first time, and the now line is worked out over timed rows only. The
  heading's counts are unchanged; moved-away rows stay in the timed list. A day with only all-day items has no list.
- `CalendarPhone.tsx`: in a row's hidden words, the device's time (CAL-11) follows the time, and the replies still out
  (CAL-6) and the player's answer (CAL-12) come before the change mark, which stays last.
- `styles/calendar.css`: `.ch-calm-band`, `.ch-calm-band__row`, `.ch-calm-band__day`.

### Why

- An all-day event was a timed-looking row whose "All day" wrapped in the time column, and a later day of a run said
  the same words with no hint which day it was.

### Verification

- `screens/calendar/__tests__/all-day-band.test.tsx` (what goes in the band; Day N of M; the band above the timed list
  with the heading's count unchanged; a band row opens its event; no list with only all-day items). Every calendar test
  file (48) green, with the CSS gates.
- Screenshots: none taken (code-only session, no dev server or browser).
