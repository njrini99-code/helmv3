# P016 — Changelog

## 2026-12-03 — Tournaments: the desk underline slides, field rows leave in place, the lineup status washes

```text
Design package: motion audit 2026-12-03, lane 4 (lists, feedback and states)
PR/commit: agent/motion-l4
Contract IDs: none
Actions: none
Data impact: none
Held items: none
```

### Changed

- `EventDesk.tsx`: the section underline slides between tabs (`useSlidePlate`, base beat, iOS curve).
- `round-actions.tsx`: the field sheet's teams run through `ListPresence` with stable row keys (a removal takes that row, not the last index).
- `LineupBuilder.tsx`: the status chip takes the changed-wash after a publish or lock.
- `tournaments-import.css`: no `box-shadow` transition (F6).
- Round 2 (W7): the live field (`LiveRound` `Field`) slides only the teams a re-read moved (`useMoverGlide`, base beat, iOS curve) and each carries the rank chip for a moment (`RankChip`, `.ch-tour-rankchip`); the rows are opaque so a slide covers what it passes.

### Why

- Motion audit 2026-12-03 (lane 4: L2, F3 / L1, L6, F6).

### Verification

- Targeted vitest suites for the page and `src/clubhouse/ui`, `npm run typecheck:fast`, the motion gate and the pressed sweep.
