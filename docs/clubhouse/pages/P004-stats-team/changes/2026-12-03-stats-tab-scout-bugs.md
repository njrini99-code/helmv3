# P004 — Changelog

## 2026-12-03 — Strokes gained bars scale to the data; the Players drill counts the ranked

```text
Design package: none (bug fixes from the Stats tab scout)
PR/commit: agent/stats-bugs
Contract IDs: 40101 (the ranked plot of who gains and loses)
Actions: none
Data impact: none
Held items: none
```

### Changed

- The phone's strokes gained by leg (the Team game card's four legs and the
  drill's legs and Team total) drew on a fixed ±4, so a −5.8 team total ran
  off the rail's end and read the same as −4. They now share one scale from
  the data, as DESIGN.md says: the largest of the four legs and the total,
  rounded up to a whole stroke, at least 1, symmetric about zero
  (`teamLegScale`, through `sgScale`). The drill's ticks name that scale
  ("−6 0 +6") instead of a fixed "−4 0 +4".
- The Players drill's headline counted every player in the grid while the
  overview card counted only the players the ranking places (those with
  strokes gained in the window). Both now count the ranked players
  (`rankedCount`), and both say so: the card's meta reads "N ranked" and the
  drill's caption "Players ranked · strokes gained a round against the Tour".

### Why

- Stats tab scout (2026-12-03), bugs 3 and 4.

### Verification

- `screens/stats/__tests__/tab-scout-fixes.test.tsx` 3 and 4: a −5.8 total
  sets ±6, small figures keep the floor of 1, the drill's total bar stops
  short of the end and its ticks read −6 0 +6; with one player unranked the
  card's meta and the drill's figure agree.
- Screenshots: none taken (code-only pass, no local server).
