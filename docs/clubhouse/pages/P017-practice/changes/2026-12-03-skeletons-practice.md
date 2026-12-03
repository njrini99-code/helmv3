# P017 — Changelog

## 2026-12-03 — The plan builder and the print studio wait in their own shapes

```text
Design package: none (Clubhouse placeholders audit, 3 Dec 2026, item 22)
PR/commit:      claude/ch-placeholders-skeletons
Contract IDs:   none
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `PracticeSkeletons.tsx`: `BuilderSkeleton`, on a desktop the green head (the way back, the
  name with when and where, the steps, the day's strip, Preview and Publish), then Drills, the
  board of blocks and the Inspector; on a phone the steps, the card with when and where, then
  the blocks. `PrintStudioSkeleton`: the head and its key, the which-plan card, four options
  with their switches, the count and the note beside the first sheet at its paper's proportion.
- `PracticeLoading.tsx`: `page="builder"` (the width from `useChPhone`, since the builder's
  desktop and phone are different pages) and `page="print"`.
- `plan/[planId]/edit/loading.tsx` and `print/[planId]/loading.tsx`: draw them, importing the
  plan sheet then Practice on the server, as the other Practice loading files do. They were
  eight plain rows.
- `styles/practice.css`: `.ch-prb-sk-green`, the bars' colours on the builder's green head.

### Why

- Clubhouse placeholders audit (owner approved 3 Dec 2026): eight plain rows were the shape of
  no page, so both pages jumped when they landed.

### Verification

- `screens/practice/__tests__/skeleton-mirror.test.tsx` (each shape, the loading files' sheets).
- Screenshots: none taken (no local build); behavior covered by unit tests.
