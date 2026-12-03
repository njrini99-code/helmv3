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

### Why

Motion audit 2026-12-03, Lane 3. The cross-page entry: `docs/clubhouse/changes/2026-12-03-motion-lane3-data-widgets.md`.
