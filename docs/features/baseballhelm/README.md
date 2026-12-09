# BaseballHelm
Status: current. This hub routes to the docs below. Owner: Nick.

## Purpose and roles
The baseball app: teams, players, stats and recruiting, on Fairway's design system.

## Observable behavior
Written down in:
- [BASEBALLHELM_CANONICAL_SPEC](../../baseball/BASEBALLHELM_CANONICAL_SPEC.md) (the spec)
- [BASEBALL_STATS_SOURCE_OF_TRUTH](../../operations/BASEBALL_STATS_SOURCE_OF_TRUTH.md)
- [baseball-route-contract-runbook](../../operations/baseball-route-contract-runbook.md)
- [BASEBALLHELM_PRODUCTION_ROADMAP](../../baseball/BASEBALLHELM_PRODUCTION_ROADMAP.md) (plan)

## Implementation pointers
- `src/app/baseball/`, `src/lib/baseball/`, components `src/components/baseball/`; tables `baseball_*`.

## Shared references
- `docs/baseball/BASEBALLHELM_CANONICAL_SPEC.md`; readiness `docs/operations/BASEBALLHELM_FEATURE_READINESS_MATRIX.md`.

## Verification
`npm run test:file -- src/lib/baseball`.

## Gaps and history
Older plans and audits stay where they are; link them here when they matter.
