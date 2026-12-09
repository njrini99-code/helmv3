# Rounds and shot tracking
Status: draft. Code pointers verified against the tree on 2026-12-09; the behavior sections are
for Nick to confirm. Owner: Nick.

## Purpose and roles
Players enter rounds hole by hole (scores, and shots when tracked); coaches review them.

## Observable behavior
Not yet written down. Confirm with Nick before treating any behavior here as approved.

## Implementation pointers
- UI: `src/clubhouse/screens/rounds/` (entry in `entry/`, review in `RoundReview.tsx`), live rounds `src/clubhouse/live/`.
- Routes: `round-new`, `round-continue`, `round-review`, `round-recover`, `rounds`, `team-rounds` in `src/clubhouse/routes/`.
- Rules: `src/lib/golf/shot-entry-rules.ts`, `round-entry-validation.ts`, `round-countable.ts`, `shot-tracking-classification.ts`.

## Shared references
- `docs/features/SHOT_TRACKING_DATA_FLOW.md`, `docs/features/SHOT_TRACKING_VERIFICATION.md`, `docs/clubhouse/pages/P011-rounds/`.

## Verification
`npm run test:file -- src/lib/golf`; Clubhouse round entry e2e `e2e/clubhouse-round-entry.spec.ts`.

## Gaps and history
Older plans and audits stay where they are; link them here when they matter.
