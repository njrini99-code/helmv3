# Changelog

## 2026-12-01 — A player's plan comes from the database already cut to their group

```text
Design package: practice audit 2026-12-01, finding 2 (P0) and rule R20
PR/commit: agent/practice-player-rls
Contract IDs: none
Actions: none
Data impact: players read golf_practice_plan_player_view / golf_practice_plan_player_live; golf_practice_plan_versions is coach-only
Held items: 20261201090000_golf_practice_plan_player_view.sql, 20261201090100_golf_practice_plan_versions_coach_only.sql
```

### Changed

- A player's plan page, Practice page and Practice home read the live plan through the player functions, never the
  versions table. The body they get names only the player's own group; other groups are empty, so letters still hold.
- A plan taken down, or for a practice that was cancelled, reads as gone, as the page already showed it.
- What a player sees is unchanged: their stops, times, stations and sheet are the same as before.
