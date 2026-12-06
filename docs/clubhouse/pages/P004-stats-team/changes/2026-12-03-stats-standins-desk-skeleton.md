# P004 — Changelog

## 2026-12-03 — Team stats waits on a desk in the bento's own shape

```text
Design package: none (the loaded bento is the design; the skeleton follows it)
PR/commit: claude/ch-placeholders-stats-standins
Contract IDs: 40201 (CH-4401)
Actions: none
Data impact: none
Held items: none
```

### Changed

- On a desk the route's skeleton is the bento's own shape
  (`StatsTeamBentoSkeleton`, `StatsBentoSkeleton.tsx`): the header, the
  window switch, then the Overview, Team game and Players cards and Season
  bests, in the bento's grid, sections and card heights. It was the old
  board's (title, trend stage, five-cell tape), so the page opened as the
  board and then jumped to the bento.
- The blocks are static `Skeleton` and `SkelLine` parts, with no shimmer or
  motion. The phone skeleton is unchanged.
- `StatsSkeletonFor` picks by the page's layout: the bento by default, the
  board's `StatsSkeleton` only for `layout="board"` (what paper prints).

### Why

- Placeholder pass, item 10: the desk loaded as the old board, then jumped.

### Verification

- `stats-desk-bento.test` › CH-4401: the skeleton's card slots and section
  names match the loaded bento's, Season bests last, and none of the board.
- `stats-player.test` › CH-5403 CH-4401: the route waits in the team bento
  on a desk, on the window the address names.
- Screenshots: none taken (no local build); behavior covered by unit tests.
  The card heights are estimates from the phone's measures and the desk's
  layout; a browser pass should confirm them.
