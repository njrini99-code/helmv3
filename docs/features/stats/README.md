# Stats
Status: current. Behavior lives in the Clubhouse page docs linked below; this hub only routes. Owner: Nick.

## Purpose and roles
Team and player statistics: scoring, strokes gained and trends, for coaches and players.

## Observable behavior
Written down and approved in the Clubhouse page docs. Read these, not this file:

| Page | Behavior, design, wiring | Every state (errors, empty, loading, toasts) | Every button and action |
| --- | --- | --- | --- |
| P004 — Stats (team) | [page docs](../../../docs/clubhouse/pages/P004-stats-team/PAGE.md) | [catalog](../../../docs/clubhouse/catalog/stats-team.md) | [manifest](../../../config/clubhouse/pages/P004-stats-team.json) (5 actions) |
| P005 — Stats (player) | [page docs](../../../docs/clubhouse/pages/P005-stats-player/PAGE.md) | [catalog](../../../docs/clubhouse/catalog/stats-player.md) | [manifest](../../../config/clubhouse/pages/P005-stats-player.json) (9 actions) |

## Implementation pointers
- UI: `src/clubhouse/screens/stats/`, route `src/clubhouse/routes/stats.tsx`, page `src/app/golf/(dashboard)/dashboard/stats/`.
- Formulas: `src/lib/golf/stat-formulas.ts`, `strokes-gained.ts`, `sg-benchmarks.ts`, `countable-round-stats.ts`.

## Shared references
- `docs/clubhouse/pages/P004-stats-team/`, `P005-stats-player/`.

## Verification
`npm run test:file -- src/lib/golf`; speed: `npm run clubhouse:perf` (see its header).

## Gaps and history
Older plans and audits stay where they are; link them here when they matter.
