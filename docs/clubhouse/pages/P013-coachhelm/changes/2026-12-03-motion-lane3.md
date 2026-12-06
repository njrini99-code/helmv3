# P013-coachhelm — Changelog

## 2026-12-03 — Team board: the hole's flight only on a real new event

```text
Design package: none (motion audit 2026-12-03, section 6 Lane 3; decisions in its section 11)
PR/commit:      agent/motion-l3
Contract IDs:   none new
Actions:        none
Data impact:    none (localStorage only: ch-seen:goal:<id>)
Held items:     none
```

### Changed

- The ball's flight plays when the stations' figures change while the board is open (new rounds in), never on
  arrival or a revisit; the once-a-session arrival is gone. A choice mid-flight still fades it on the quick beat.
  Figures a tap brought in (Retry, pull to refresh) show at once.
- Ask: a draft's landing in its card (M-ASK-45, 46) finishes within 520 ms of the tap: the copy leaves at once and flies over
  360 ms on the iOS curve, and the slot's pop ends with it. Reduce Motion fades the slot; Animations off shows it at once.

### Why

Motion audit 2026-12-03, Lane 3. The cross-page entry: `docs/clubhouse/changes/2026-12-03-motion-lane3-data-widgets.md`.
