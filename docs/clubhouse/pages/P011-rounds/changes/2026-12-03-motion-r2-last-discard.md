# P011-rounds — Changelog

## 2026-12-03 — Rounds: the last "more" round's section leaves with motion

```text
Design package: none (motion audit 2026-12-03, round 2)
PR/commit:      agent/motion-l3-r2
Contract IDs:   none new
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- Discarding the last of the "N more unfinished rounds" no longer drops the section at once. The section and what follows it
  are one `ListPresence`: the section leaves as a row does (fades and shrinks to .96 over 180 ms, ease-out, its last row
  inside it), and everything below slides up into its room on transform (260 ms, iOS curve). Reduce Motion and Animations
  off remove it at once; first paint never moves.
- Discarding the hero round moves the next one up into the hero card; that render swaps at once, so the same round never
  leaves the list beside itself in the hero.

### Why

Owner: "fix all motion stuff". Motion audit 2026-12-03, round 2.
