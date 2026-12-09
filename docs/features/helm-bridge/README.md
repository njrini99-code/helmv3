# Helm Bridge (admin spaces)
Status: draft. Code pointers verified against the tree on 2026-12-09; the behavior sections are
for Nick to confirm. Owner: Nick.

## Purpose and roles
The internal admin and operations space: today, people, product, reliability and shipping views.

## Observable behavior
Not yet written down. Confirm with Nick before treating any behavior here as approved.

## Implementation pointers
- `src/app/admin/spaces/` (`today`, `people`, `product`, `reliability`, `ship`, `desk`); shared look in `spaces/_ui`.
- Helpers `src/lib/bridge/`.

## Shared references
- `docs/bridge/generated/`; `docs/superpowers/specs/helm-bridge/` (build plan).

## Verification
`npm run test:file -- src/app/admin`.

## Gaps and history
Older plans and audits stay where they are; link them here when they matter.
