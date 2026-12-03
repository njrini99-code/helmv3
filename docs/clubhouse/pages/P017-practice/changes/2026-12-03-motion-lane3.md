# P017-practice — Changelog

## 2026-12-03 — Run: a practice that finishes on screen says so once

```text
Design package: none (motion audit 2026-12-03, section 6 Lane 3; decisions in its section 11)
PR/commit:      agent/motion-l3
Contract IDs:   none new
Actions:        none
Data impact:    none (localStorage only: ch-seen:goal:<id>)
Held items:     none
```

### Changed

- After the end: "Done · N of M scored" when the plan had scored drills. If practice finished while Run was open,
  the line fades in over 180 ms with one success haptic; opened afterwards, it is simply there.
- The block's time-left bar is `scaleX` from its leading edge, never a width.
- A saved drill score (Run, or a player's own) answers with one success haptic; a save that lands as practice ends leaves
  the success to Run's finish, so the two never stack.

### Why

Motion audit 2026-12-03, Lane 3. The cross-page entry: `docs/clubhouse/changes/2026-12-03-motion-lane3-data-widgets.md`.
