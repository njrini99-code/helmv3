# P007 — Changelog

## 2026-12-03 — SwipeRow: an opt-in row that only opens (Roster's), Messages unchanged

```text
Design package: P003 ROS-2 (owner pick, 2026-12-03)
PR/commit:      agent/roster-picks
Contract IDs:   P003 30191, 31790; Messages' C8 rows unchanged
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `ui/SwipeRow.tsx` takes opt-in props, all defaulting to today's row: `full={false}` (no full-swipe commit: a side
  opens to its actions and letting go never runs one), several actions a side, `actionWidth`, `as="li"` and a
  caller's `data-ctl`. A row that only opens marks its threshold with the light `press`; a full-swipe row keeps the
  selection tick.
- Every row, Messages' too: a claimed swipe dispatches `ch-swipe-claim` so a hold under the finger gives up, claims
  the touch so a pull to refresh can't start under it, and yields to a pull already under way.

### Why

- Roster's rows (ROS-2) offer Message and two availability states, and a long swipe must never write one.

### Verification

- `ui/__tests__/SwipeRow.test.tsx` and `lib/__tests__/swipe-row.test.ts` unedited and passing;
  `ui/__tests__/swipe-row-many.test.tsx`, `lib/__tests__/swipe-row-open.test.ts` new.
