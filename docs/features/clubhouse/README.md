# Clubhouse (GolfHelm UI)
Status: draft. Code pointers verified against the tree on 2026-12-09; the behavior sections are
for Nick to confirm. Owner: Nick.

## Purpose and roles
Every GolfHelm coach and player screen: shell, navigation, sign-in room, phone and desktop layouts.

## Observable behavior
Not yet written down. Confirm with Nick before treating any behavior here as approved.

## Implementation pointers
- Tree guide: `src/clubhouse/AGENTS.md`. Who gets Clubhouse: `src/clubhouse/gate.ts`.
- Routes `src/clubhouse/routes/*.tsx`, mounted by `src/app/golf/(dashboard)/dashboard/**/page.tsx`.
- Screens `src/clubhouse/screens/<feature>/`, primitives `src/clubhouse/ui/`, shell `src/clubhouse/shell/`.
- Tokens `src/clubhouse/styles/tokens.css`; preview fixtures `src/app/clubhouse-preview/`.

## Shared references
- Design language `design/refresh/DESIGN_LANGUAGE.md`; per page `docs/clubhouse/pages/P001-shell` … `P017-practice`.
- State and open decisions `docs/clubhouse/STATUS.md`; phone `docs/clubhouse/MOBILE.md`.

## Verification
`npm run clubhouse:check`; the `ux-check` skill; Playwright suites in `playwright.clubhouse.config.ts`.

## Gaps and history
Older plans and audits stay where they are; link them here when they matter.
