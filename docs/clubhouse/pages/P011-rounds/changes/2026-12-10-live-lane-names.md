# P011 — Changelog

## 2026-12-10 — Live: a lane is named by what it draws, then in words

```text
Design package: GolfHelm ultra polish, fix pass (audit 2026-12-10)
PR/commit: agent/golfhelm-ultra-polish (#2827)
Contract IDs: none
Actions: none
Data impact: none
Held items: none
```

### Changed

- `live/PlayerLane.tsx`: the lane's button has no `aria-label`. Its name is its
  content: the player's drawn name, then the rest of `laneAria` in a
  screen-reader-only span ("Sofia Reyes, 2 under par through 11, playing hole
  12, par 3. Qualifier, round 2."). The drawn shorthand (the disc, the sub line,
  the score and thru) is hidden from it. A lane without a press keeps its group
  label.
- `e2e/clubhouse-ui-check/known-axe.json`: the Live and Roster entries are gone;
  both screens pass at both widths.

### Why

- The lane's label had to hold every drawn word in order ("R2 · 12 · Par 3",
  "−3", "thru 11"), which a spoken sentence cannot do (axe
  label-content-name-mismatch, WCAG 2.5.3). VoiceOver reads the same sentence as
  before.

### Verification

- Targeted vitest suites, the full Clubhouse unit suite, `tsc`, and axe
  (label-content-name-mismatch) on the fixture preview at 1440 in Chromium and
  at 402 in WebKit: 0 violations. Not seen in Safari or on an iPhone.
