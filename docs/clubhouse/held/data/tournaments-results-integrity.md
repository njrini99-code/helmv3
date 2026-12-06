# HELD DATA PLAN: Tournaments results integrity (P016)

```text
Plan ID: HD-tournaments-results-integrity
Status: RELEASED
Pages: Tournaments (P016)
Feature: calendar_events
Migration: supabase/migrations/20261202130000_golf_tournament_results_integrity.sql
Date: 2026-12-02
```

## Requirement

These are the database fixes from the Tournaments audit of 2026-12-01 (`~/helm-audit-runs/2026-12-01-tournaments-audit/REPORT.md`). They cover bugs 1, 2, 3, 4, 6, 7 and 8, and business rules T1, T3, T4, T5, T6, T9, T11 and T13.

1. **Swaps.** Substitutions are on by default, so a sick player can be swapped for round 2.
2. **Finished rounds freeze.** A final, cancelled or official round refuses score writes until it is reopened, with a reason. The same holds for the holes of a player's linked GolfHelm round (peer review 2026-12-02, finding 6): its holes and shots take no insert, update or delete while the tournament round is final or cancelled or the event is official, matching `tournaments-holes.ts`.
3. **Cancelled rounds.** A washed-out round can be cancelled ("doesn't count"), and official ignores it.
4. **Notes are coach-only.** WD/DQ notes are kept from teammates.
5. **Players see what was published.** Players see the published lineup, not a draft saved after it.
6. **Our own field row.** Every event has its own field row.
7. **Time zone.** The create and edit RPCs read the team-settings time zone.

## Tables / columns

- **New:** `golf_tournament_score_notes`, keyed by `(round_event_id, player_id)` with `note` (1 to 280 characters). Coach-only.
- **New:** `golf_tournaments.lineup_published_entries` (jsonb).
- **Changed defaults:** `golf_tournaments.substitutions` now defaults to true.
- **Changed checks:**
  - `golf_tournament_rounds.status` gains `cancelled`;
  - `golf_tournament_result_marks.state` gains `cancelled`.

## RLS / permissions

- **Score notes table:**
  - select: a coach of the team, or an admin;
  - all writes: a coach of the team;
  - anon: no access.
- **Trigger functions:** three, all SECURITY DEFINER with `search_path = ''`. Neither anon nor authenticated can execute them.
- **RPCs:** they stay SECURITY INVOKER.

## SQL preparation status

WRITTEN — HOLD — NOT APPLIED. The migration has been applied only to the local Docker stack. The pgTAP file `supabase/tests/rls/golf_tournament_results_integrity.sql` passed 17 of 17 there. It now has 25 checks: the 8 linked-hole and shot cases were added afterwards and run in CI only (no local stack was started).

## Rollback

`supabase/rollbacks/20261202130000_golf_tournament_results_integrity.rollback.sql` was rehearsed forward, back and forward again on local.

## Tests

`supabase/tests/rls/golf_tournament_results_integrity.sql` covers the freeze and reopen, cancelled rounds and official, notes, the published snapshot, our own field row, the substitutions default and the linked round's holes and shots.
