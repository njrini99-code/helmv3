# P016-tournaments — Changelog

## 2026-12-02 — A player reads teammates' totals, not their rounds

```text
Design package: none (data read only)
PR/commit: agent/qualifiers-teammate-reads (#2722)
Contract IDs: none new
Actions: none
Data impact: read path only; held migration 20261202140000
Held items: 20261202140000_golf_teammate_reads_narrow (apply after 20261202120200; the app deploys first)
```

### Changed

- The player's event (`loadPlayerTournaments`, the final scores of a round in their lineup) reads teammates' linked
  rounds through `golf_teammate_round_totals` (id, player, status, total) instead of `golf_rounds`, via
  `src/lib/golf/teammate-round-reads.ts`. Until the function exists it falls back to the table; any other error is the
  section's failure, as before. The screen is unchanged.

### Why

Owner decision Q6, 2 Dec 2026: teammates get only score and rank from each other's rounds (players may be minors).
