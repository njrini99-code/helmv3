# P009 — Changelog

## 2026-12-03 — Qualifiers: only moved rows slide, with a rank chip; the status washes on change

```text
Design package: motion audit 2026-12-03, lane 4 (lists, feedback and states)
PR/commit: agent/motion-l4
Contract IDs: none
Actions: none
Data impact: none
Held items: none
```

### Changed

- `rank-slide.ts`: `rankMovers` keeps the longest run of rows that held their relative order; the rest are movers. `useRankMovers` names them on the re-read and for 1.5 s after.
- `QualifierDetail.tsx`, `QualifierDetailPhone.tsx`: `RankSlot`'s slide goes to the movers only; each carries `RankChip` (up green, down ink; `ch-in`). The status pill and the rounds-submitted figure (desk "Rounds submitted", phone "Rounds in") take the changed-wash when they change after first paint (`.ch-qf-wash`).
- `qualifiers.css`: travelling translates move to the iOS curve; `box-shadow` transitions are gone (F6).

### Why

- Motion audit 2026-12-03 (lane 4: W7, L6, F6, F7).

### Verification

- Targeted vitest suites for the page and `src/clubhouse/ui`, `npm run typecheck:fast`, the motion gate and the pressed sweep.
