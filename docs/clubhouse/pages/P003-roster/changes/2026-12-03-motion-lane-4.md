# P003 — Changelog

## 2026-12-03 — Roster: removed players leave in place, the sort FLIP on the iOS curve

```text
Design package: motion audit 2026-12-03, lane 4 (lists, feedback and states)
PR/commit: agent/motion-l4
Contract IDs: none
Actions: none
Data impact: none
Held items: none
```

### Changed

- `Roster.tsx`, `ui/DataTable.tsx`: the desk table opts into `presence` (keyed on search, filter and sort, so those are cuts).
- `RosterPhoneCrh.tsx`: the playing, injured and inactive groups run through `ListPresence` with `reorder={false}` (the sort FLIP owns reorders).
- `use-flip-rows.ts`: the marks token (360 ms) and the iOS curve, no literal; `roster.css` travelling translates on the iOS curve and no `box-shadow` transitions (F6, F7).
- Round 2: the canopy roster tile's hover shadow is the shared `.ch-lift` layer (opacity, 110 ms in, about 150 ms out, fine pointers only) under its 2 px rise, never a box-shadow change; the open player keeps its ring and no lift.

### Why

- Motion audit 2026-12-03 (lane 4: F3 / L1, F6, F7).

### Verification

- Targeted vitest suites for the page and `src/clubhouse/ui`, `npm run typecheck:fast`, the motion gate and the pressed sweep.
