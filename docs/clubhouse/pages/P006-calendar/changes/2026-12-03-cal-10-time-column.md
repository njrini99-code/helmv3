# P006 — Changelog

## 2026-12-03 — Calendar: the Day row's time column fits overnight runs, AM and PM, and larger text (CAL-10 A)

```text
Design package: Calendar design options 2026-12-03 (tab-p006-calendar.json), CAL-10 option A, owner pick
PR/commit:      agent/calendar-picks
Contract IDs:   60104 (section 01 prose), 61901 (section 19 prose)
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- Built on the tab scout's midnight and Dynamic Type fixes (#2759): `fmtHour(24)` already reads "12:00 AM".
- `screens/calendar/model.ts`: `rowTimes` is a row's two time lines: the start (bare on the phone's Day row) over the end
  with its half ("6:30" over "7:30 AM"); an overnight run's first day ends where the run ends ("10:00" over "→ 2:00 AM"),
  its last day reads "Until" over "2:00 AM", and a middle day "All day". The 24-hour clock writes its own way.
- `CalendarPhone.tsx` (Day rows) and `views.tsx` (`AgendaView`, the List): both use `rowTimes`. In the List, whose time is
  read aloud, the arrow is hidden and said as "until".
- `styles/calendar.css`: the phone Day row's time column is `calc(60 * var(--ch-type-k))` (it was `max(44px, 44 × k)`),
  and neither row's time wraps.

### Why

- At the larger text sizes "10:30" ran into the rail's dot, the phone row had no AM or PM anywhere (a 6:30 lift and a
  6:30 dinner looked alike), and an overnight run's first day said nothing about where it ended.

### Verification

- `screens/calendar/__tests__/row-times.test.ts` (plain, overnight first, middle and last days, midnight, 24-hour);
  `time-column-dynamic-type.test.ts` updated to the 60-unit column and no-wrap.
- Screenshots: none taken (code-only session, no dev server or browser). The wider column takes 16 px from the title; a
  long class title at 390 is not checked in a browser.
