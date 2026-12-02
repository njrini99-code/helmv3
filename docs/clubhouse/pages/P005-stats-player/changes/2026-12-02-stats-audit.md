# P005 — Changelog

## 2026-12-02 — Inactive players keep their own stats; detailed stats scoped

```text
Design package: none (logic only, no visual change)
PR/commit: agent/stats-fixes
Contract IDs: none
Actions: getDetailedStats (scope)
Data impact: held migrations 20261202120000, 20261202120100, 20261202120200
Held items: all three migrations (owner decides)
```

### Changed

- An inactive player opening Stats sees their own profile (the route reads their inactive membership from the session's player id,
  `resolveOwnStatsTeam`) instead of "no team". An unreadable team row means no tour benchmark, never the men's by default.
- `getDetailedStats` reads the player's own rounds, or for a coach only rounds on teams they staff and only for an active or
  inactive member (`detailedStatsScope`).
- Strokes gained follows the one estimate policy and the coverage rule (see P004).
- P3: focus areas and goals read up to 100 (was 20), flagged when full; Last 10's floor in the team's zone.

### Why

- Stats audit 2026-12-02 S6 and P2-5.

### Verification

- Unit tests under `src/clubhouse/__tests__`, `src/clubhouse/data/__tests__` and `src/clubhouse/screens/stats`; pgTAP for the held
  migrations run on the local stack.
