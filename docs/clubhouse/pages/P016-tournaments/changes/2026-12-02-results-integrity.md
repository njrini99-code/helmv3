# P016-tournaments — Changelog

## 2026-12-02 — Swaps after lock, reopen and official, the field by hand, publish tells the squad

```text
Design package: none (feature and logic fixes from the Tournaments audit 2026-12-01)
PR/commit: agent/tournaments-fixes (PR #2720)
Contract IDs: CH-16024, CH-16073, CH-16074 (new error toasts)
Actions: saveTournamentField (new); publishTournamentLineup notifies; linkTournamentRound checks the round's owner;
         enterTournamentScore keeps the note coach-only; setTournamentRoundStatus takes 'cancelled'
Data impact: held migration 20261202130000_golf_tournament_results_integrity.sql
Held items: docs/clubhouse/held/data/tournaments-results-integrity.md
```

### Changed

- **Swap player.** After the lineup locks, Live shows "Swap player" on a round that hasn't started. The swap applies to that round and every later one. Substitutions are now on by default (T1).
- **Reopen round.**
  - A final round shows "Reopen round", which needs a reason.
  - Until then, every score write is refused: Live lanes, Enter holes, Import and links (T4).
  - Reopening an official event's round takes back official.
- **Cancel round.** A started round can be cancelled with a reason ("doesn't count"). It leaves the team and event math, and official ignores it (T6).
- **Mark official and Reopen results.**
  - The desk offers "Mark official" once every round that counts is final.
  - Official freezes every score write (T5).
  - "Reopen results" needs a reason.
- **The field by hand.** "Add the field" / "Edit the field" on the desk takes each team's round totals and place, plus our own place (T9). Every event now has our own field row. Our row alone draws no field.
- **Publishing tells the squad.**
  - The travelling squad gets a bell and push notice, from a first publish or a re-publish. A reveal scheduled for later tells nobody yet.
  - Players see the published lineup until the coach publishes again.
  - A draft saved after publishing shows "Saved changes aren't published yet", and the key reads "Publish changes" (T3).
- **Short-handed lineups.** A short-handed lineup publishes, with a warning, once the players who count are set.
- **Compare.** A linked card that was never submitted (coach hole-by-hole, import) reaches Compare once its round is final. Stats still wait for the player's own submit (T10).
- **Notes stay with coaches.** A WD or DQ note is kept in a coach-only table, so teammates can't read it (T13).
- **Hole pars.** Hole-by-hole saves use the course's own par for the hole when it is on file.
