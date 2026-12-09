---
paths:
  - "supabase/**"
  - "**/*.sql"
  - "src/lib/supabase/**"
  - "scripts/db/**"
---
# Database work
- Read `src/lib/types/database.ts` before writing SQL; guessed column names are the most common failure.
- Migrations are forward-only files in `supabase/migrations/`. Try risky ones (RLS, grants, `DROP`, type
  changes, backfills) on the local stack first (`docs/operations/LOCAL_DATABASE.md`), then
  `npm run test:rls`. Nick applies production migrations (`docs/operations/APPLY_PATH.md`); stop at the PR.
- `supabase/migrations/HELD.md` lists migrations deliberately not applied: read its row before touching one.
- Server code uses `createClient()` from `@/lib/supabase/server`; client components use `@/lib/supabase/client`.
- No hook or permission rule blocks destructive SQL: the care above is the guard. What is enforced:
  `docs/CONTROL_PLANE_ENFORCEMENT.md`.
