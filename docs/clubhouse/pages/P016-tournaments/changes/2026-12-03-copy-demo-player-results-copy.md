# P016-tournaments — Changelog

## 2026-12-03 — The player's event drops Team results; two lines of copy fixed

```text
Design package: none (Clubhouse placeholder sweep, 3 Dec 2026, items 20, 21, 33)
PR/commit:      claude/ch-placeholders-copy-demo
Contract IDs:   CH-16393 retired; CH-16312 copy changed; none new
Actions:        none
Data impact:    none (no migration; the player's read is unchanged)
Held items:     none
```

### Changed

- `PlayerEvent`: the "Team results" section is gone (CH-16393, retired). It only ever said the result was on the
  coach's page, even with every round final. The team's result is worked out from the round lineups and the field's
  scores, which RLS keeps the coach's (20261024100100; held file 4 would widen them), so a player can't read it.
  `loadPlayerTournaments` no longer returns the `results` stub, and `ChTourPlayerEvent` and the preview fixture drop
  the field. The player's own rounds, the coach's shared note and the reflection are unchanged.
- Home, no event upcoming or live (CH-16312), on the phone and the desktop: "Add an event and it shows here with its
  lineup." Tournaments has no travel, so the line no longer promises it.
- Import results, Paste: the box's sample row names no one ("Player name", "Team name") in the same tab-separated
  columns, in place of a demo player at the demo team.

### Why

The placeholder sweep (3 Dec 2026) found a section that could never show its content, a promise of travel the screen
never keeps, and a demo player's name in a real coach's import box.

### Verification

- `tournaments-player.test`: the player's event has no Team results section, complete or live.
- `data/__tests__/tournaments.test`: a player's event carries no team result and no `results` field.
- `tournaments-home.test` › CH-16312: the line names the lineup and never travel.
- `tournaments-import.test`: the paste box's sample row is neutral and splits into the six tab-separated columns.
- Screenshots: none taken (no local build); behavior covered by unit tests.
