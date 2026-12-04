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
- `parts.tsx`: "You vs the line" is the viewer's standing, a named figure: its place and its to-par plate roll their changed digits once (`DigitRoll`; `ToParPlate` gains `roll`). The list card's own standing (`QualifiersList.tsx`) rolls its to-par the same way. Board plates still take new values at once. The no-roll notes in `rank-slide.ts` and `qualifiers.css` now cite the earned-change doctrine.
- Round 2: the hero, the herobox and the list cards lift on hover by a layer of their own (opacity, 110 ms in, about 150 ms out, fine pointers only; `.ch-lift` and the hero's `::before`), never a box-shadow change.

### Why

- Motion audit 2026-12-03 (lane 4: W7, W12, L6, F6, F7).

### Verification

- Targeted vitest suites for the page and `src/clubhouse/ui`, `npm run typecheck:fast`, the motion gate and the pressed sweep.
