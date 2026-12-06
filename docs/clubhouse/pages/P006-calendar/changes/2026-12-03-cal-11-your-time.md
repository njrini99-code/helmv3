# P006 — Changelog

## 2026-12-03 — Calendar: when the phone is in another zone, the Calendar says so and gives the local time (CAL-11 A)

```text
Design package: Calendar design options 2026-12-03 (tab-p006-calendar.json), CAL-11 option A, owner pick
PR/commit:      agent/calendar-picks
Contract IDs:   60104 (section 01 prose)
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `screens/calendar/device-zone.ts`: `useDeviceZone` reads the device's zone with `useSyncExternalStore`, null on the
  server and while hydrating, so the comparison appears just after mount with no hydration mismatch.
- `screens/calendar/model.ts`: `zoneOffsetMin`, `zoneGapMin` (the team's zone against the device's at one instant, so a
  DST change on either side is right), `zoneGapWords` ("2 hours ahead of you", "1 hour behind you") and `yourTimeLine`
  ("6:10 AM your time"; "9:30 PM Thu your time" when it falls on another day; nothing for all day or a later day of a run).
- `CalendarPhone.tsx`: the eyebrow reads "Eastern time · 2 hours ahead of you" (the gap in champagne ink); a Day row adds
  "6:10 AM your time" under its place, and says it in its hidden words.
- `inspector.tsx`: the sheet's time fact adds the same line under the team's time (a later day of a run reads its first
  day's start).
- `Calendar.tsx`: the desk masthead's line adds the gap after the zone.
- `styles/calendar.css`: `.ch-zone-gap` (champagne ink: attention, not a warning), `.ch-calm-ev__yours`, `.ch-in__yours`.

### Why

- The eyebrow said "Eastern time" whether or not the phone was in Eastern. Away weeks are when timing matters most and
  when players are least sure which clock they are reading.

### Verification

- `screens/calendar/__tests__/zone-gap.test.tsx`: the gap in winter, in summer and across the 1 November 2026 change
  (Phoenix keeps no DST), the words, the local line with another day and on the 24-hour clock; the eyebrow, the row and
  its hidden words, the sheet, the desk masthead, and silence when the zones agree.
- Screenshots: none taken (code-only session, no dev server or browser).
