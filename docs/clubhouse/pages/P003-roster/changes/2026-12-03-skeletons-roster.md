# P003 — Changelog

## 2026-12-03 — A player's Roster waits as the team Roster

```text
Design package: none (Clubhouse placeholders audit, 3 Dec 2026, item 16)
PR/commit:      claude/ch-placeholders-skeletons
Contract IDs:   30201 (CH-3401), wording only
Actions:        none
Data impact:    none
Held items:     none
```

### Changed

- `RosterSkeleton.tsx`: for a player (the shell's role), the desktop skeleton is TeamRoster's
  shape: the head with no actions, the coaches' list, the bar and the team's face cards. No
  Export or Invite keys and no coach-only panel (`ch-rs-sp`). The phone's list sits under
  "Players" for a player and "Active" for a coach. The coach's skeleton is unchanged.

### Why

- Clubhouse placeholders audit (owner approved 3 Dec 2026): a player waited on the coach's
  page, with keys and a panel they never get.

### Verification

- `screens/roster/__tests__/roster-skeleton-role.test.tsx` (CH-3401, each role).
- Screenshots: none taken (no local build); behavior covered by unit tests.
