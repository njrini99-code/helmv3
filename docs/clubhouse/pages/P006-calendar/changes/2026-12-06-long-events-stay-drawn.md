# P006 — Changelog

## 2026-12-06 — A long event stays on the calendar for as long as it lasts

```text
Design package: none (bug found by the owner's other session after the 5 Dec deploy: "a Calendar bug cutting long events short")
PR/commit:      agent/live-bugs
Contract IDs:   60302 (the loaded window)
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `data/calendar.ts`, `data/calendar-trips.ts`, `screens/calendar/model.ts`: the loops that draw a multi-day event on each of its days (all-day blocks, timed events past midnight, trips) stopped 62 days after the window's first day. The window became the month grid and 42 days either side on 5 Dec (up to 126 days), so a block of two or three months was drawn for its first 62 window days and then dropped, leaving the current month empty. They now draw every day of the span that is inside the window (`spanDaysInWindow`).
- A one-off blocked-time row counted its 62 days from its own start, so a block that began more than two months back was lost. It now takes the same helper.

### Verification

- `screens/calendar/__tests__/span-days-in-window.test.ts` pins 100-day and 6-month blocks, a span inside the window, spans outside it, every anchor of a year, and a long blocked-time row. The Calendar and data test folders pass (1,031 tests), typecheck passes. Not seen on a screen (code only this week).
