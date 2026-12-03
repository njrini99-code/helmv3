# P002 — Changelog

## 2026-12-03 — Desktop Home waits as the dashboard it lands as

```text
Design package: none (Clubhouse placeholders audit, 3 Dec 2026, item 3)
PR/commit:      claude/ch-placeholders-skeletons
Contract IDs:   20201 (CH-2401), wording only
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `HomeSkeleton.tsx`: on a desktop, the head in the reader's shape, then the `.ch-h-dash`
  grid CoachHome and PlayerHome draw: the week's card with its seven days and the agenda on
  the left, the feature card and the latest round on the right, then the two wide cards
  across both columns. The retired leaderboard rows (`ch-h-lb`) and form bars (`ch-h-form`)
  are gone. The phone branch is unchanged.
- `SkeletonDeskHead.tsx`: the stage line and the form bars under the head are gone, so the
  head is the loaded head's shape for either role.

### Why

- Clubhouse placeholders audit (owner approved 3 Dec 2026): the desktop skeleton was the
  retired two-pane leaderboard layout, so the page jumped when it landed.

### Verification

- `__tests__/home.test.tsx` (CH-2401: the dash grid, two columns, four cards, two wide cards,
  seven days, no leaderboard or form) and `__tests__/stats-geometry.test.tsx` (each role's head
  and grid).
- Screenshots: none taken (no local build); behavior covered by unit tests.
