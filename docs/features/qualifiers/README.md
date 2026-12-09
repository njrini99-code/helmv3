# Qualifiers
Status: draft. Code pointers verified against the tree on 2026-12-09; the behavior sections are
for Nick to confirm. Owner: Nick.

## Purpose and roles
Coaches run qualifying rounds; standings decide who travels.

## Observable behavior
Not yet written down. Confirm with Nick before treating any behavior here as approved.

## Implementation pointers
- UI: `src/clubhouse/screens/qualifiers/`, route `src/clubhouse/routes/qualifiers.tsx`.
- Rules: `src/lib/golf/qualifier-*.ts` (standings, lifecycle, exemptions, adjustments).

## Shared references
- `docs/clubhouse/pages/P009-qualifiers/`.

## Verification
`npm run test:file -- src/lib/golf`.

## Gaps and history
Older plans and audits stay where they are; link them here when they matter.
