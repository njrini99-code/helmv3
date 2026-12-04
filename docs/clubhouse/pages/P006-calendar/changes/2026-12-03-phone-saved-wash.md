# P006-calendar — Changelog

## 2026-12-03 — Calendar: the saved event's row takes the wash on the phone (MO-9 option B; fix to #2729's L6)

```text
Design package: motion options 2026-12-03 (motion-2.json), MO-9 option B, owner pick; motion audit L6 (scout finding on #2729)
PR/commit:      agent/motion-picks (#2758)
Contract IDs:   none new
Actions:        none
Data impact:    none
Held items:     none
```

### Fixed

- **L6 on the phone (MO-9 B).** After a save, `Calendar.tsx` marked the day it landed on with `data-ch-saved`, but
  its selector looked only inside the desk's `.ch-cal`, so the phone Calendar (`.ch-calm`) never washed. `washTargets`
  now covers both. On the desk it washes the day's cell or column, as before. On the phone it washes the saved event's
  own row (`li[data-ev-id]`) in each list that shows that day: Day view, and the agenda under Month. That way the wash
  says which event changed. The row is the edited event's id, or for a new event the ids that were not on that day
  before the save. When that row is not in the list (a busy block, a tournament that replaced its event), the day's
  whole agenda takes the wash instead. The wash shows at once on a layer behind the row, under its top seam, then
  fades over the reveal beat on ease-out, using opacity only. No new motion: the row still appears at once. As on
  the desk, the wash holds 520 ms under Reduce Motion and Animations off, and only the fade goes.

### Verified

- `src/clubhouse/__tests__/calendar.test.tsx` ("L6 MO-9 B …": an edit on the phone washes only that event's row; the
  agenda is the fallback when the row is absent) and
  `src/clubhouse/screens/calendar/__tests__/saved-wash-css.test.ts`. Code only: no browser or device pass.
