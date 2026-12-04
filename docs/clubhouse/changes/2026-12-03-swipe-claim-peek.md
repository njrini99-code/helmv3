# Clubhouse (cross-page) — Changelog

## 2026-12-03 — A swipe's claim cancels a peek's hold; rows that only open

```text
Design package: P003 ROS-2 (owner pick, 2026-12-03)
PR/commit:      agent/roster-picks
Contract IDs:   P003 30191, 31790
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `lib/swipe-row.ts`: `SwipeShape` and `swipeShape()` for a row with no full swipe (`SWIPE_ACTION_WIDE_PX` 84);
  `swipeOffset`, `swipeArmed` and `swipeLanding` take it as an optional last argument (absent: as before), and
  `SWIPE_CLAIM_EVENT`.
- `ui/Peek.tsx`: `PeekTarget` gives its hold up on `ch-swipe-claim`. Once a swipe row captures the pointer the
  target no longer sees the finger move, so a sideways drag of 10 px (inside the peek's own slop) used to open the
  peek half a second later under the swiped row.
- `styles/controls.css`: side-by-side actions (`.is-many`), and the amber (`is-warn`) and ink (`is-plain`) tones,
  which flip with the theme. Red stays for a destructive action only.

### Why

- Roster's swipe rows (ROS-2) sit around a peek target.

### Verification

- `ui/__tests__/swipe-row-many.test.tsx` (the 40 px drag, 500 ms later, no peek; it fails without the claim),
  `lib/__tests__/swipe-row-open.test.ts`; `__tests__/peek.test.tsx` and `ui/__tests__/peek-fit.test.tsx` passing.
