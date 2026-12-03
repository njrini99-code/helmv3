# Changelog

## 2026-12-01 — A player's Plan rows come through the player function

```text
Design package: practice audit 2026-12-01, finding 2 (P0)
PR/commit: agent/practice-player-rls
Contract IDs: none
Actions: none
Data impact: the player branch reads golf_practice_plan_player_live (team-scoped) instead of golf_practice_plan_versions
Held items: 20261201090000_golf_practice_plan_player_view.sql, 20261201090100_golf_practice_plan_versions_coach_only.sql
```

### Changed

- A player's practices are marked with a published plan from `golf_practice_plan_player_live`, since players can no
  longer select the versions table. A cancelled practice has no plan for them.
- Before that function is on the database, the Plan row is left off (as for a missing table), never "didn't load".
