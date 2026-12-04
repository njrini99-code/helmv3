# P006 — Changelog

## 2026-12-03 — Calendar: midnight, the phone List's Reply, cancelled counts, the time column

```text
Design package: none (Calendar tab scout, 3 Dec 2026, BUGS.md)
PR/commit:      agent/home-cal-bugs
Contract IDs:   60104 (wording, section 01 prose), 61901 (section 19 prose)
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `lib/clock-format.ts`: 24:00, the end of a day, reads "12:00 AM" (it read "12:00 PM", noon);
  `meridiemOfHour`, `clockHourLabel` and `clockAxisLabel` agree. Noon is unchanged.
- `screens/calendar/model.ts`: `fmtHour` always says the half for midnight; `rangeLabel` puts
  an end at midnight in the AM ("10:00 PM – 12:00 AM", not "10:00 – 12:00 AM"); new `endLabel`
  is a list row's second time: the end, "12 AM" among the phone's bare times, and nothing on a
  later day of a run, whose first line already says "Until 2:00 AM" or "All day". Used by the
  List row (`views.tsx`) and the phone Day row (`CalendarPhone.tsx`). The desk block takes the
  fix through `clockFromMinutes`.
- `views.tsx` (`AgendaView`): a player's row says Reply when their reply is still owed, as the
  phone's Day row does. The view is shared, so the desk's list says it too.
- `CalendarPhone.tsx`: the week strip's dots and the day's count leave out cancelled events, as
  the desk's count does (`Calendar.tsx`); a day with any adds "· N cancelled", so a day with only
  a cancelled event does not read as a bare "0 events" over a struck row.
- `styles/calendar.css`: the phone Day row's time column is `max(44px, calc(44 * var(--ch-type-k)))`,
  so it grows with Dynamic Type.

### Why

- Calendar tab scout (2026-12-03), read from code and confirmed in code before each fix.

### Verification

- `lib/__tests__/clock-format-midnight.test.ts`, `screens/calendar/__tests__/midnight-labels.test.ts`,
  `phone-list-counts.test.tsx`, `time-column-dynamic-type.test.ts`.
- Screenshots: none taken (code-only session, no dev server or browser); behaviour covered by unit tests.
