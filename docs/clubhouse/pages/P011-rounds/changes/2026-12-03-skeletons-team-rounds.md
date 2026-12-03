# P011 — Changelog

## 2026-12-03 — Team rounds waits as its table

```text
Design package: none (Clubhouse placeholders audit, 3 Dec 2026, item 15)
PR/commit:      claude/ch-placeholders-skeletons
Contract IDs:   none (CH-11413 unchanged)
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `TeamRoundsSkeleton.tsx`: on a desktop, the table in its real columns (`ch-trd-tbl`): the
  label row, then two month bands over their rows, each row's date, player, course, tee, type,
  score, to par and open cells in the loaded cells' classes. The phone keeps a month's section
  and its rows (switched in CSS).

### Why

- Clubhouse placeholders audit (owner approved 3 Dec 2026): the generic rows were not the
  table, so the page jumped when it landed.

### Verification

- `screens/rounds/__tests__/team-rounds-skeleton.test.tsx` (CH-11413).
- Screenshots: none taken (no local build); behavior covered by unit tests.
