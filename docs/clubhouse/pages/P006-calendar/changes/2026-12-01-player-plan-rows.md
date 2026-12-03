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
- 2026-12-03 (Codex review of PR #2710): the read passes the window the calendar shows (the events read's own bounds) as
  `p_from` / `p_to`, so the function's 200-plan cap counts only the practices in view. Before, it was the team's 200 newest
  live plans, and a team with more lost the Plan rows of an older month. The window is held migration
  `20261203090000_golf_practice_player_live_window.sql` (`20261201090000` is applied and unchanged). Until it is applied,
  the windowed call answers PGRST202 and the read calls again with the team alone, so the Plan rows are what they were
  before the window; any other failure is still the plan read failing.
