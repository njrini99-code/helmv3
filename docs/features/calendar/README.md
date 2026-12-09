# Calendar
Status: draft. Code pointers verified against the tree on 2026-12-09; the behavior sections are
for Nick to confirm. Owner: Nick.

## Purpose and roles
Team events (practices, qualifiers, tournaments, classes) on one calendar for coaches and players.

## Observable behavior
Not yet written down. Confirm with Nick before treating any behavior here as approved.

## Implementation pointers
- UI: `src/clubhouse/screens/calendar/`, route `src/clubhouse/routes/calendar.tsx`; logic `src/lib/calendar/`.

## Shared references
- `docs/clubhouse/pages/P006-calendar/`; `docs/features/CALENDAR_COMPREHENSIVE_IMPLEMENTATION_PLAN.md` (history).

## Verification
`npm run test:file -- src/lib/calendar`.

## Gaps and history
Older plans and audits stay where they are; link them here when they matter.
