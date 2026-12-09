# Stats
Status: draft. Code pointers verified against the tree on 2026-12-09; the behavior sections are
for Nick to confirm. Owner: Nick.

## Purpose and roles
Team and player statistics: scoring, strokes gained and trends, for coaches and players.

## Observable behavior
Not yet written down. Confirm with Nick before treating any behavior here as approved.

## Implementation pointers
- UI: `src/clubhouse/screens/stats/`, route `src/clubhouse/routes/stats.tsx`, page `src/app/golf/(dashboard)/dashboard/stats/`.
- Formulas: `src/lib/golf/stat-formulas.ts`, `strokes-gained.ts`, `sg-benchmarks.ts`, `countable-round-stats.ts`.

## Shared references
- `docs/clubhouse/pages/P004-stats-team/`, `P005-stats-player/`.

## Verification
`npm run test:file -- src/lib/golf`; speed: `npm run clubhouse:perf` (see its header).

## Gaps and history
Older plans and audits stay where they are; link them here when they matter.
