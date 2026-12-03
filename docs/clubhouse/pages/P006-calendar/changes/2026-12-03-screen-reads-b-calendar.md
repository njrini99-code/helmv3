# P006 — Changelog

## 2026-12-03 — Calendar says when trips or a player's own hours didn't load

```text
Design package: none (placeholder audit, screen reads; items 28 and 29)
PR/commit: claude/ch-placeholders-screen-reads-b
Contract IDs: CH-6214, CH-6286 (new)
Actions: none
Data impact: none (no new read; a failed read is carried instead of dropped)
Held items: none
```

### Changed

- `data/calendar.ts`: `loadCalendar` carries a failed trips read as
  `tripsError` (still logged as `clubhouse.calendar.trips`).
- `Calendar.tsx`: a failed trips read shows "Trips didn’t load" with Try again
  (CH-6214) under the other partial-failure notices. With another read failed
  too, it folds into the page's one notice (CH-1209), which names trips. Before,
  a trip with no event of its own silently went missing.
- `hours/PracticeHours.tsx`: a player whose own row didn't load (the roster read
  it comes from failed) sees "Your hours didn’t load" with Try again (CH-6286),
  never an empty week or "No warnings this week". A coach's failed roster read
  is still CH-6282.

### Why

- A failed read must not look like a calendar without trips, or a week with
  nothing to count.

### Verification

- Screenshots: none taken (no local build); behavior covered by unit tests.
- `calendar.test` › CH-6214 (notice and Try again, folding into CH-1209, a full
  read says nothing, and the loader's `tripsError` with events still listed);
  `practice-hours.test` › CH-6286 (a player's failed row, and a full empty week
  still drawn as before).
