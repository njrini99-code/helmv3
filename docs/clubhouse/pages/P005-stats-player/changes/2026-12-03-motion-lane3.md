# P005-stats-player — Changelog

## 2026-12-03 — Stats: widgets move only on earned change

```text
Design package: none (motion audit 2026-12-03, section 6 Lane 3; decisions in its section 11)
PR/commit:      agent/motion-l3
Contract IDs:   none new
Actions:        none
Data impact:    none (localStorage only: ch-seen:goal:<id>)
Held items:     none
```

### Changed

- Leg bars, Team Rank whiskers and dots glide by transform, never `left`/`width` (F1).
- Change chips settle, goal bars fill by `scaleX` once per new value since the last view (success haptic only when
  reached), the tape's dial arc moves, and the sparkline's last point pops, each only on a change after mount.
- `DigitRoll` on the team scoring average and a player's SG per round; never on first paint or while scrubbing.
- The scoring chart's range morph eases on the iOS curve token.
- "Personal best" reads "Best score" on the best-round card and the rounds list.
- Desk overview: the SG total zone rolls its changed digits (`ZoneBig roll`), keyed by player so another player shows still.

### Why

Motion audit 2026-12-03, Lane 3. The cross-page entry: `docs/clubhouse/changes/2026-12-03-motion-lane3-data-widgets.md`.
