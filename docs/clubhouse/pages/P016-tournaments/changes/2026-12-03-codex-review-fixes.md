# P016-tournaments — Changelog

## 2026-12-03 — A cancelled round counts for nobody; the field sheet saves only host places (Codex review)

```text
Design package: Codex review findings on PR #2720
PR/commit: agent/codex-tourn-coachhelm
Contract IDs: none new
Actions: saveTournamentField receives only places the host entered
Data impact: none (no migration)
Held items: none
```

### Fixed

- A cancelled round is left out of every team's total and out of team par, so standings no longer compare our total
  without that round against opponents' totals with it. The cancelled score still shows in its round column.
- The field sheet fills place and Tied only from a place the host entered (`hostPlace`). A calculated place shows as the
  input's placeholder and saves as nothing, so saving the sheet no longer freezes calculated places as final.
