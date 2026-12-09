# Roles and permissions
Status: draft. Code pointers verified against the tree on 2026-12-09; the behavior sections are
for Nick to confirm. Owner: Nick.

## Purpose and roles
Who can see and change what: coach, player, staff and admin, per team; enforced by RLS in the database.

## Observable behavior
Not yet written down. Confirm with Nick before treating any behavior here as approved.

## Implementation pointers
- Server: `src/lib/auth/` (`golf-dashboard-role.ts`, `ownership.ts`, `verify-player-access.ts`, `session.ts`).
- Database: RLS policies in `supabase/migrations/`, tested by pgTAP in `supabase/tests/`.

## Shared references
- `docs/architecture/USER_ROLE_DATA_OWNERSHIP.md`; `docs/architecture/system-maps/helm-database-map.md`.

## Verification
`npm run test:rls`; `npm run test:file -- src/lib/auth`.

## Gaps and history
Older plans and audits stay where they are; link them here when they matter.
