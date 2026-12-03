# P005 — Changelog

## 2026-12-03 — Desk skeleton in the bento's shape; two failed reads are said

```text
Design package: none (the loaded bento is the design; the skeleton follows it)
PR/commit: claude/ch-placeholders-stats-standins
Contract IDs: 50201 (CH-5403), 50617 (CH-5212), 50626 (CH-5216, new)
Actions: getSprayChartData (answers `failed` on a failed read)
Data impact: none (no new read, table or column; no math changed)
Held items: none
```

### Changed

- On a desk the route's skeleton is the bento's own shape
  (`StatsPlayerBentoSkeleton`, `StatsBentoSkeleton.tsx`): the header (a
  coach's way back, avatar, name bar and three actions; a player's "My
  stats"), the window switch, then each card's frame in the bento's
  sections, slots and heights. It was the tabbed profile's, so the page
  opened as the old profile and then jumped to the bento. The blocks are
  static, with no shimmer. The phone skeleton is unchanged, and
  `StatsProfileSkeleton` stays for `layout="tabs"`.
- Where shots finish (CH-5212): `getSprayChartData` answered a failed read
  (no access, a query error, a throw) with an empty answer, so the panel
  said "No tee shots with a finish are logged in this window." (CH-5315).
  It now answers `failed: true`; `loadSpray` logs it and sets
  `sprayError`, so the panel says "Where shots finish didn’t load." with Try
  again. A window that truly has no shots still reads CH-5315.
- Rest of team (CH-5216, new): when a coach's read of the team's list fails,
  the profile carries `teamError`. The print profile's "Rest of team" line
  reads "Didn’t load" in its place, and the scoring detail's caption ends
  "Team didn’t load", instead of the line disappearing as if the team had
  no average. Logged `clubhouse.stats.teamMembers`.

### Why

- Placeholder pass, items 10, 11 and 27: the desk jumped layouts, a failed
  spray read read as no shots, and a failed team read hid the team line.

### Verification

- `stats-desk-bento.test` › CH-5403 (player and coach): the skeleton's slots
  and section names match the loaded bento's; `stats-player.test` › CH-5403
  CH-4401 for the route.
- `stats-data.test` › CH-5212 and CH-5315: a failed read answers `failed`,
  an empty window does not. `stats-parity.test` › CH-5212: the panel shows
  the didn't-load notice and never CH-5315; an empty answer still shows
  CH-5315.
- `stats-parity.test` › CH-5216 (loader) and `stats-scrub.test` › CH-5216
  (`PlayerStage`).
- Screenshots: none taken (no local build); behavior covered by unit tests.
  The card heights are estimates; a browser pass should confirm them.
