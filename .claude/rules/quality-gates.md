---
paths:
  - ".github/workflows/**"
  - "vitest.config.ts"
  - "eslint.config.mjs"
  - "**/*.test.ts"
  - "**/*.test.tsx"
  - "**/*.test.mjs"
  - "*-baseline.json"
  - ".*-baseline.json"
---
# Checks
- Inner loop: `npm run check:changed`. One file: `npm run test:file -- <paths>`.
- Choose checks by what changed (`docs/operations/GATES.md`): a `'use server'` surface needs `npm run build`;
  a migration or policy needs `npm run test:rls`; docs or agent files need `npm run docs:check`.
- `typecheck:fast` (TS 7) is the local loop and PR gate; `typecheck` (TS 6, what `next build` runs) is the main
  gate. Never call `.bin/tsc` directly.
- Do not raise a baseline, skip a test or loosen a rule to get green. Fix the cause or report it.
