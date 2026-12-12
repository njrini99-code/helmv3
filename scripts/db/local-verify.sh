#!/usr/bin/env bash
# Every database check this repo has, against the local Supabase stack
# (Docker via OrbStack), in about a minute. Nothing here touches staging or
# production.
#
#   npm run db:local:verify              # rebuild from supabase/migrations, then check
#   npm run db:local:verify -- --no-reset  # check the stack as it is
#
# Steps, each reported PASS/FAIL, exit 1 if any FAIL:
#   1. Docker is up (starts OrbStack if it is installed and stopped) and the
#      stack is running (`supabase start` if not).
#   2. `supabase db reset`: replays every migration and the local seeds,
#      the same rebuild CI's supabase job does.
#   3. `supabase db lint` (plpgsql_check) on every app schema. Printed, not
#      gating: it reports dynamic SQL behind a to_regclass guard as an error.
#   4. Supabase advisors: no WARN/ERROR finding outside
#      config/baselines/local-advisor-baseline.json.
#   5. Every pgTAP suite under supabase/tests/rls in one pg_prove run.
#   6. Schema invariants (`npm run db:drift:check`) against the stack.
set -uo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT" || exit 2
CLI="$ROOT/node_modules/.bin/supabase"
[ -x "$CLI" ] || CLI=supabase
RESET=1
for arg in "$@"; do
  case "$arg" in
    --no-reset) RESET=0 ;;
    -h|--help) sed -n '2,20p' "$0"; exit 0 ;;
  esac
done

fails=0
step() { printf '\n== %s\n' "$1"; }
pass() { printf '[PASS] %s\n' "$1"; }
fail() { printf '[FAIL] %s\n' "$1"; fails=$((fails + 1)); }

step "Docker and the local stack"
if ! docker info >/dev/null 2>&1; then
  if command -v orbctl >/dev/null 2>&1; then
    orbctl start >/dev/null 2>&1 || true
    for _ in $(seq 1 40); do docker info >/dev/null 2>&1 && break; sleep 2; done
  fi
fi
if ! docker info >/dev/null 2>&1; then
  fail "Docker is not running (start OrbStack)"
  exit 1
fi
pass "Docker is up"
if ! "$CLI" status >/dev/null 2>&1; then
  "$CLI" start >/dev/null 2>&1 || { fail "supabase start"; exit 1; }
fi
pass "local stack is running"

if [ "$RESET" = 1 ]; then
  step "Rebuild from supabase/migrations"
  if "$CLI" db reset --yes >/dev/null 2>&1; then
    pass "db reset ($(ls supabase/migrations/*.sql | wc -l | tr -d ' ') migration files)"
  else
    fail "db reset: rerun \`$CLI db reset --yes\` to see the failing migration"
    exit 1
  fi
fi

step "plpgsql_check lint (informational)"
schemas="$(docker exec supabase_db_helmv3 psql -U postgres -tAc \
  "select string_agg(nspname, ',') from pg_namespace where nspname = 'public' or nspname like 'helm\_%'" 2>/dev/null)"
"$CLI" db lint --schema "${schemas:-public}" --level error --output-format json 2>/dev/null | node -e '
  let raw = ""; process.stdin.on("data", (c) => (raw += c)).on("end", () => {
    let results = [];
    try { results = JSON.parse(raw).results || []; } catch { console.log("(lint output was not JSON)"); return; }
    if (!results.length) { console.log("no errors"); return; }
    for (const fn of results) for (const i of fn.issues || [])
      console.log(`  ${i.level} ${fn.function}: ${i.message}${i.statement ? ` (line ${i.statement.lineNumber}, ${i.statement.text})` : ""}`);
  });'

step "Supabase advisors"
if node scripts/db/local-advisor-ratchet.mjs; then pass "no new advisor findings"; else fail "advisors"; fi

step "pgTAP"
tmp_dir="$(mktemp -d)"
trap 'rm -rf "$tmp_dir"' EXIT
for f in supabase/tests/rls/*.sql; do
  case "$f" in */_helpers.sql) continue ;; esac
  { cat supabase/tests/rls/_helpers.sql; grep -Ev '^\\i(r)? .*_helpers\.sql$' "$f"; } > "$tmp_dir/$(basename "$f")"
done
if out="$("$CLI" test db "$tmp_dir" 2>&1)"; then
  pass "$(printf '%s\n' "$out" | grep -E '^Files=' | head -1)"
else
  printf '%s\n' "$out" | grep -E 'not ok|Failed|^Files=|^Result' | head -30
  fail "pgTAP"
fi

step "Schema invariants"
if DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres npm run -s db:drift:check >/dev/null 2>&1; then
  pass "db:drift:check"
else
  fail "db:drift:check (run it with DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres to see why)"
fi

printf '\n%s\n' "$([ "$fails" = 0 ] && echo 'local-verify: all checks passed' || echo "local-verify: $fails check(s) failed")"
if [ "$fails" = 0 ]; then exit 0; fi
exit 1
