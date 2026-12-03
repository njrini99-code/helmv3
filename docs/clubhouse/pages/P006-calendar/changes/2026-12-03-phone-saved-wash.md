# P006-calendar — Changelog

## 2026-12-03 — Calendar: the saved-day wash reaches the phone (fix to #2729's L6)

```text
Design package: motion audit 2026-12-03, L6 (scout finding on #2729)
PR/commit:      agent/motion-picks (#2758)
Contract IDs:   none new
Actions:        none
Data impact:    none
Held items:     none
```

### Fixed

- **L6 on the phone.** After a save, `Calendar.tsx` marks the day it landed on with `data-ch-saved`, but its selector
  looked only inside the desk's `.ch-cal`, so the phone Calendar (`.ch-calm`) never washed. The selector is now
  `washSelector(date)`, which covers both. The phone's day agenda (`.ch-calm-agenda`, in `CalendarPhone.tsx` DayPage)
  carries the date and takes the same wash as a desk cell: it shows at once on a layer behind the rows, then fades over
  the reveal beat on ease-out, using opacity only. Reduce Motion and Animations off zero the fade with the tokens.

### Verified

- `src/clubhouse/__tests__/calendar.test.tsx` ("L6 the phone day takes the saved-day wash") and
  `src/clubhouse/screens/calendar/__tests__/saved-wash-css.test.ts`. Code only: no browser or device pass.
