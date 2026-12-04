# P004 — Changelog

## 2026-12-03 — Team stats: the Players sort moves only who changed place, and a player pushes

```text
Design package: none (owner picks MO-16 A and MO-7 B, 2026-12-03)
PR/commit:      agent/motion-nav
Contract IDs:   41605 (CH-4605) new
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `Players` (`StatsTeamPhone`): switching Avg and SG slides only the rows that changed place, over 360 ms on the iOS
  curve (`useFlipRows`); a 180 ms crossfade of the list under Reduce Motion; nothing with Animations off. Choosing the
  sort already chosen moves nothing.
- Opening a player pushes their stats as a page of its own, and Back to Team pops (MO-7, shared change). The phone's
  team and player views remount on that change (their sort and leg are session state, so they are kept).

### Verification

- `screens/stats/__tests__/players-sort-flip.test.tsx`, `lib/__tests__/nav-motion-stats-player.test.ts`. Not checked
  on a device.
