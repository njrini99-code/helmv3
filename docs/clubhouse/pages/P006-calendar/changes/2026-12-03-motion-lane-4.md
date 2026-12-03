# P006 — Changelog

## 2026-12-03 — Calendar: the saved day washes, past events keep their ink after a tap, travel on the iOS curve

```text
Design package: motion audit 2026-12-03, lane 4 (lists, feedback and states)
PR/commit: agent/motion-l4
Contract IDs: none
Actions: none
Data impact: none
Held items: none
```

### Changed

- `Calendar.tsx`: after an event or round save, once the re-read (or the move to that range) lands, the month cell for that day takes the changed-wash (`data-ch-saved`, a layer under the cell shows at once, holds 520 ms through `useChangedWash`, then fades on the reveal beat). Information, not motion: it holds under Reduce Motion.
- `change-note.tsx`, `day-timeline.tsx`: rows and the day slide travel on the iOS curve (F7).
- `editor.tsx`: a refused form and the invitations-failed toast tick `error`, not `warning` (the close-with-changes prompt keeps `warning`).
- `calendar.css`: the past-event `:not(:hover)` rules get `(hover: none)` twins, so a tap on iPhone no longer leaves an ended event at full ink; the `filter` transition on event bars is gone (F6).
- Practice hours (`hours/WeekFigure.tsx`): a player's week hours roll their changed digits (`DigitRoll`), and on the phone a hairline under the figure fills to the week's share of its limit, growing from the share this device last showed for that week (`useChangedValue` with a `persistKey`), on the marks beat, transform only. First paint, a new week and Reduce Motion show it still.
- Round 2: the saved-day wash also shows in the Week and Day views: the day's column (`.ch-wk__col`, now carrying `data-date`) takes the same layer, under its events.

### Why

- Motion audit 2026-12-03 (lane 4: F6, F7, L6, haptics, hover guard).

### Verification

- Targeted vitest suites for the page and `src/clubhouse/ui`, `npm run typecheck:fast`, the motion gate and the pressed sweep.
