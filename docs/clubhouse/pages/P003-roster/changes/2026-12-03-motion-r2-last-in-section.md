# P003-roster — Changelog

## 2026-12-03 — Roster (phone): a section emptied by a removal leaves with motion

```text
Design package: none (motion audit 2026-12-03, round 2)
PR/commit:      agent/motion-l3-r2
Contract IDs:   none new
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- The phone roster's Active, Injured and Inactive sections are one `ListPresence`. Removing the last player in a section
  takes the section out the way a row leaves (fades and shrinks to .96 over 180 ms, ease-out) and the sections below slide
  up into its room on transform (260 ms, iOS curve). A section emptied by a move (a status or availability change) swaps at
  once, as do Reduce Motion and Animations off; first paint never moves.

### Why

Owner: "fix all motion stuff". Motion audit 2026-12-03, round 2.
