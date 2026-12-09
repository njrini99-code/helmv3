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
- Do not raise a baseline, skip a test or loosen a rule to get green. Fix the cause or report it.
