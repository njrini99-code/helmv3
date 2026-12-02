# P004 — Changelog

## 2026-12-02 — Stats audit: one SG policy, coverage, par-3, inactive players, export

```text
Design package: none (logic only, no visual change)
PR/commit: agent/stats-fixes
Contract IDs: CTL-P004-019, CH-4001
Actions: none
Data impact: held migrations 20261202120000, 20261202120100, 20261202120200
Held items: all three migrations (owner decides)
```

### Changed

- Business rules S1-S10 are written down in `RULES.md`.
- A round counts as shot-tracked only with usable shots on 14 of 18 holes (7 of 9). A failed shots read now reads
  "SG basis unknown" (`SG_BASIS_UNKNOWN`) instead of no claim.
- Export (CTL-P004-019, CH-4001) goes through `ExportButton` / `lib/csv.ts`: the share sheet on a phone and in the iOS app, a
  download elsewhere, the toast only once the file is out. Columns: Player, From, To, Rounds, Scoring avg, Rounds with SG, the four
  legs, SG total, Baseline, Estimated SG (`screens/stats/team-export.ts`).
- Held migrations (owner decides): par-3 tee shot is Approach in SQL (`20261202120000`, recompute `20261202120100`); coaches read
  inactive members' round stats (`20261202120200`).
- P3: same-day rounds ordered by posting time, then id; Most improved compares to par per 18; Last 10's floor in the team's zone.

### Why

- Stats audit 2026-12-02 (S2, S3, S4, S9, S10).

### Verification

- Unit tests under `src/clubhouse/__tests__`, `src/clubhouse/data/__tests__` and `src/clubhouse/screens/stats`; pgTAP for the held
  migrations run on the local stack.
