# Changelog

## 2026-12-01 — Scored drills (RULES.md F5, kept simple)

```text
Design package: RULES.md section E, F5; owner 2026-12-01 "Get it all done", then "don't go overboard": makes or points only
PR/commit: agent/practice-scored-drills
Contract IDs: CH-17006, CH-17112 (reused; no new code)
Actions: recordDrillScore (new), clearDrillScore (new), setDrillScoreFormat (new)
Data impact: held migration 20261201140000 (golf_team_drills.score_format, golf_practice_drill_results, two functions)
Held items: 20261201140000 (HELD.md); until it is applied every scoring read answers nothing and the pages draw without it
```

### Changed

- A team drill's page has Scoring: none, makes out of N, or points, with an optional best note, and the team's recent results.
- Run shows Scores for the block under way when its drill is scored: pick a player, − and + or the number pad, Save, and the
  next player without a score is picked. A points drill offers its outcomes ("Holed +3") as quick adds. A coach can clear an entry.
- A player's "Your practice" has "Your scores": their own entry for each scored drill and their last few results for it.
- A player sees only their own results; coaches see the team's. Results never reach round stats, SG or recruiting.
- 2026-12-03 (Codex review of PR #2718): a player's score never replaces their coach's, even when both first scores arrive
  together. The check moves into the record function's conflict update, in held migration
  `20261203090100_golf_practice_score_coach_guard.sql` (`20261201140000` is applied and unchanged); no app change, and the
  player still reads "Your coach already entered this score". pgTAP `golf_practice_drill_results.sql` is 40 checks.

### Why

- Coaches wanted a number on a drill without a stats product: a score is part of practice, entered where practice happens.

### Verification

- `supabase/tests/rls/golf_practice_drill_results.sql` (38) on the local stack; unit tests for the format and score rules,
  the actions and the entry components.
