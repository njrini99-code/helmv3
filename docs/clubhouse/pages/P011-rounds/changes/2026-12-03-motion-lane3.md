# P011-rounds — Changelog

## 2026-12-03 — Rounds: the posted tick draws, and record chips arrive after the review

```text
Design package: none (motion audit 2026-12-03, section 6 Lane 3; decisions in its section 11)
PR/commit:      agent/motion-l3
Contract IDs:   none new
Actions:        none
Data impact:    none (localStorage only: ch-seen:goal:<id>)
Held items:     none
```

### Changed

- Post round: the ring fades, then the tick draws (`ch-check-ink`, 360 ms, 80 ms later) with the success haptic as
  the ink starts.
- Round review holds the record-chip row while history loads (F3), and fades the chips in once the review has landed,
  glyphs scaling 0.8 to 1 (W13). No second haptic.
- Round card: the unused `settle` prop and `is-just` class are gone.
- Rounds: a discarded unfinished round leaves through `ListPresence` (Lane 4's remove): it fades and shrinks to .96 over
  180 ms ease-out, and the rounds below close the gap over 260 ms on the iOS curve. Animations off: it goes at once.
- Round review: the SG total zone rolls its changed digits (`ZoneBig roll`), keyed by round.

### Why

Motion audit 2026-12-03, Lane 3. The cross-page entry: `docs/clubhouse/changes/2026-12-03-motion-lane3-data-widgets.md`.
