---
paths:
  - ".github/workflows/**"
  - ".circleci/**"
  - "vitest.config.ts"
  - "eslint.config.mjs"
  - "scripts/**"
  - "**/*.test.ts"
  - "**/*.test.tsx"
  - "**/*.test.mjs"
  - "*-baseline.json"
  - ".*-baseline.json"
---
<!-- markdownlint-disable MD003 MD007 MD012 MD013 MD022 MD028 MD032 MD034 MD036 MD037 MD038 MD040 MD041 MD050 MD060 -->

## Quality gates — ratchets, lint, CI, tests

Loads when you touch the verification machinery. A gate that cannot fail is
not a gate — every item below exists because a check ran green while
verifying nothing.

### Ratchets
Baseline files record known-bad counts that may only shrink; the count
lives in the file, never in prose. Never raise a baseline to pass a
build — fix the violation and re-run the `--update` command. Adding a new
violation always fails regardless of baseline.

### Gates that do not currently enforce coverage
- `check:types-drift` silently degrades to a warning + `exit 0` if
  `SUPABASE_ACCESS_TOKEN` is unset in CI — a passing job doesn't prove the
  secret exists. It is not a PR gate: `types-regen.yml` runs it
  after db-apply, on push to main and every 3h, and opens the regen PR.
- `check:ledger` has a test proving the guard works, but no workflow
  invokes `scripts/db/check-migration-ledger.mjs` itself.
- The Golf e2e suite's coach/player auth gates read env vars at module load
  time. `playwright.config.ts` now loads `.env.local` via dotenv before any
  spec is collected, so a local `.env.local` is enough on its own. Locally a
  missing credential still skips visibly; in CI it fails the run instead of a
  silent, always-green skip.
- `orphans:mounts` has no CI caller.
- `test:rls` is pgTAP (`scripts/db/test-pgtap.sh`), not vitest; the vitest
  `rls` project matches zero files by design.
- A file under `scripts/__tests__/` only runs if `vitest.config.ts` names
  it explicitly (no glob) or an npm script/workflow calls `node --test` on
  it directly — unreferenced either way, it's decorative.

### Tests — three separate systems
| Layer | Runner | Where | CI |
|---|---|---|---|
| Unit/unit-dom/integration/business/contract | vitest projects | `src/**/*.test.{ts,tsx}` + named `scripts/**` files | `test:run`, `test:integration` |
| RLS | pgTAP | `supabase/tests/rls/*.sql` | Supabase lint + RLS tests job |
| E2E | Playwright | `e2e/**` | the a11y smoke (`nightly.yml`'s `pr-smoke-a11y` job) runs nightly and on dispatch, never on PRs; the full suite is manual (`workflow_dispatch`, `full_e2e=true`) |

`npm test` runs unit + unit-dom only, the fast loop. `npm run test:all` runs
every project. `npm run test:file -- <paths>` is the scoped inner loop — same
two projects, no serialize queue, for iterating on one file before the gate.

### Running a gate takes longer than a Bash call
A full local pass is 8-12 minutes and `scripts/serialize.mjs` queues it behind
gates in sibling worktrees (`HELM_GATE_SLOTS`, default 2; no slot in 8 minutes
exits 75 with a retry command), while the Bash tool times out at 120s. Background the run and read its log; never poll it with
`sleep`. `typecheck` and `typecheck:fast` set `--max-old-space-size=8192`
themselves — `tsc` costs ~2.85 GB here and dies at the default heap.

### Lint
`npm run lint` is the gate; `npm run lint:ratchet` enforces the count.
ESLint does not catch `text-[Npx]` arbitrary Tailwind values. The Review
Gate's blocking rules live in `config/review-rules/ast-grep/` and
`config/review-rules/semgrep/` — that directory name is historical; CI consumes
them directly. A zero-finding semgrep run is not evidence of a clean tree —
check the scanned-file count.

### Typecheck
`typecheck:fast` (TS 7, `@typescript/native/bin/tsc`) is the local loop and PR gate; `typecheck`
(TS 6, `typescript/bin/tsc`, what `next build` runs) stays the main gate on 6.x. Never call `.bin/tsc`.

### CI shape
`.github/workflows/detect-changes.yml`, ONE `workflow_call` reusable workflow called by `ci.yml` and `codeql.yml` (feature-awareness and migration-lockdown decide in-job), is the shared changed-path detector: outputs `code`, `knowledge`, `python`, `actions`. Path lists live in `.github/path-filters.yml`.

`ci.yml`: `code` gates `Next build`/`Unit tests`/`Supabase lint + RLS tests` — each reads `.github/path-filters.yml` in its own first steps (no `needs: detect-changes`) and finishes green with nothing to do when nothing code-relevant changed — → required `CI aggregate`. `pr-smoke-a11y` and `sentry-snapshot-capture` are advisory jobs inside `nightly.yml` (not separate workflows), run nightly and on dispatch behind that workflow's own `next-build`. `review-gate.yml` → required `Review Gate aggregate`. `codeql.yml`: three required `Analyze (...)` legs + non-required `CodeQL`; `javascript-typescript` is gated by the shared `code` output. `baseball-readiness-matrix.yml`: advisory, no `pull_request`. `feature-awareness.yml`: advisory, classifies docs-only diffs in its own first step. `migration-lockdown.yml`: `block-historical-edits`, every PR, decides from its own `git diff`. `claude-code.yml`: gated agent run. `playwright.yml` (manual only) downloads `ci.yml`'s `next-build` artifact when one exists, building only as a fallback. CircleCI: weekly heavy jobs + branch-gated native compiles. `main`'s required checks come from GitHub branch protection (`enforce_admins` is off, `strict` is off); take the list from GitHub, not from this file.
