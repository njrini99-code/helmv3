# P002 — Changelog

## 2026-12-02 — Home strokes gained follows the Stats estimate policy

```text
Design package: none (logic only, no visual change)
PR/commit: agent/stats-fixes
Contract IDs: none
Actions: none
Data impact: none
Held items: none
```

### Changed

- Coach Home (leaderboard, form, four parts, team grid, round cards) and Player Home draw strokes gained through the one estimate
  policy (`applySgPolicy`, `stats-common.ts`): a round whose strokes gained was estimated from the scorecard, or that has usable
  shots on fewer than 14 of 18 holes, has none on Home, as on Stats. A failed shots read leaves the figures and sets
  `sgBasisUnknown`, drawn as an "SG basis unknown" chip beside the SG figure (owner decision 2 Dec 2026).
- The shots read runs beside the holes and per-round stats reads: no extra round trip (`home-reads.test.ts`).
- P3: Last 10's twelve-month floor ends on the team's today (Coach Home's read waits for the zone read beside the roster, same round trip; Player Home's year cut).

### Why

- Stats audit 2026-12-02 S2/S3: one strokes gained rule on every screen (owner approved 2 Dec 2026: estimates left out).

### Verification

- Unit tests under `src/clubhouse/__tests__`, `src/clubhouse/data/__tests__` and `src/clubhouse/screens/stats`; pgTAP for the held
  migrations run on the local stack.
