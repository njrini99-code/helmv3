# P009-qualifiers — Changelog

## 2026-12-02 — A player reads the board, not teammates' rounds

```text
Design package: none (data read only)
PR/commit: agent/qualifiers-teammate-reads (#2722)
Contract IDs: none new
Actions: none
Data impact: read path only; held migration 20261202140000
Held items: 20261202140000_golf_teammate_reads_narrow (apply after 20261202120200; the app deploys first)
```

### Changed

- A player's list and detail read the board's rounds through `golf_qualifier_board_rounds` (the board's columns,
  completed non-test rounds only) instead of `golf_rounds`; a coach reads the table as before. Until the function
  exists the read falls back to the table; any other error is the rounds flag, never an empty board. The screen is
  unchanged.

### Known gap after the migration

- The live feed (`screens/qualifiers/live.ts`) listens to `golf_rounds` changes. Realtime applies RLS, so once the
  migration is applied a player's board no longer refreshes by itself when a teammate posts; it refreshes on the
  player's own post and on the next visit or pull. The coach's feed is unchanged.

### Why

Owner decision Q6, 2 Dec 2026: teammates get only score and rank from each other's rounds (players may be minors).
