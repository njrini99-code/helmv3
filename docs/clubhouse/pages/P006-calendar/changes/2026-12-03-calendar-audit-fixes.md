# P006-calendar — Changelog

## 2026-12-03 — Calendar audit fixes: late starts, blocked time, phone List, deep links

```text
Design package: calendar audit 2026-12-03 (~/helm-audit-runs/2026-12-03-calendar-audit/REPORT.md)
PR/commit: agent/calendar-audit-fixes
Contract IDs: none
Actions: none
Data impact: none in the UI; the PR's held migration is not applied
Held items: 20261203120000_golf_event_attendance_player_guard (supabase/migrations/HELD.md)
```

### Changed

- F4: a new start keeps the event's length only to 11:59 PM, and an End past it is held there, so a 10 PM start no
  longer reaches Publish with an end the server refuses. An overnight event left on its day keeps its stored end.
- F13: the editor says when an event overlaps the coach's own blocked time; the overlap list, the event's warning and
  the Overlap panel name it as "your blocked time"; open times and the new event's first window leave it out.
- F22: the phone List shows a range whose events are all past, as the desktop list does, instead of "Nothing on the
  calendar in this range".
- F23: one occurrence of a series edited on its own reads "Repeats (editing this event)" in the review, not "Does not
  repeat".
- F24: `?new=1` with a date opens the editor on that day, on the phone too.
- F25: `?event=<id>` for an event this viewer can't open (removed, or a meeting they are not on) toasts "This event
  isn't available".
- F9: a class block whose class no one here owns is not drawn for the coach. F15: the roster, blocked time and
  Practice hours' marks are paged. F27: the `[demo-seed]` marker never shows in notes.

### Why

- Each was a finding of the 2026-12-03 calendar audit that needed no owner decision.

### Verification

- `src/clubhouse/screens/calendar/__tests__/calendar-audit-screens.test.tsx` (F4, F13, F22-F25) and
  `src/clubhouse/data/__tests__/calendar-audit-reads.test.ts` (F9, F15, F25, F27).
- Not checked in real Safari or on the iPhone.
