# CoachHelm (AI coach)
Status: draft. Code pointers verified against the tree on 2026-12-09; the behavior sections are
for Nick to confirm. Owner: Nick.

## Purpose and roles
CoachHelm reads a team's and a player's golf data and turns it into insights, plans and chat answers for coaches and players.

## Observable behavior
Not yet written down. Confirm with Nick before treating any behavior here as approved.

## Implementation pointers
- Engine and reads: `src/lib/coachhelm/` (start at its `README.md`).
- UI: `src/clubhouse/screens/coachhelm/`, route `src/clubhouse/routes/coachhelm.tsx`, page `src/app/golf/(dashboard)/dashboard/coachhelm/`.
- API: `src/app/api/coachhelm/`. How Helm calls Claude: the `helm-claude-sdk` skill.

## Shared references
- `docs/clubhouse/pages/P013-coachhelm/`; `docs/architecture/coachhelm-evidence-contract.md`;
  `docs/architecture/coachhelm-visual-playbook.md`.

## Verification
Tests beside the code in `src/lib/coachhelm/**/__tests__/`; `npm run test:file -- src/lib/coachhelm`.

## Gaps and history
Older plans and audits stay where they are; link them here when they matter.
