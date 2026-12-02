# P003 — Changelog

## 2026-12-02 — Roster strokes gained follows the Stats estimate policy

```text
Design package: none (logic only, no visual change)
PR/commit: agent/stats-fixes
Contract IDs: none
Actions: none
Data impact: none
Held items: none
```

### Changed

- Roster's strokes gained and legs read rounds through `loadSgRounds` (`stats-common.ts`), so they follow the Stats estimate
  policy and the 14-of-18-holes coverage rule. A failed shots read sets `sgBasisUnknown`, drawn as an "SG basis unknown" chip beside the SG figure (owner decision 2 Dec 2026).
- P3: a player's latest round on a day with two is the later-posted one (`newestFirst`).

### Why

- Stats audit 2026-12-02 S2/S3.

### Verification

- Unit tests under `src/clubhouse/__tests__`, `src/clubhouse/data/__tests__` and `src/clubhouse/screens/stats`; pgTAP for the held
  migrations run on the local stack.
