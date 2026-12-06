# Clubhouse (cross-page) — Changelog

## 2026-12-03 — A time of 24:00 reads 12:00 AM, not noon

```text
Design package: none (Calendar tab scout, 3 Dec 2026, BUGS.md)
PR/commit:      agent/home-cal-bugs
Contract IDs:   none new (P006 60104 wording)
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `lib/clock-format.ts`: `clockFromMinutes` takes the half from the hour of the day (`h % 24`),
  so 24:00, the end of a day, reads "12:00 AM" in 12 hours (it read "12:00 PM") and "00:00" in
  24 as before. `meridiemOfHour`, `clockHourLabel` and `clockAxisLabel` agree. Every value
  below 24:00 reads as it did. Calendar is where an end at midnight shows (P006 change note of
  the same date); Classes and the time fields format the same way and only ever change at 24:00.

### Verification

- `lib/__tests__/clock-format-midnight.test.ts`; `lib/__tests__/clock-format.test.ts` unchanged and passing.
