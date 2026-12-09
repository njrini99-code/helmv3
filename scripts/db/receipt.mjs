#!/usr/bin/env node
/**
 * scripts/db/receipt.mjs — a commit-to-database receipt.
 *
 * Answers one question with evidence instead of memory: "for THIS commit, what
 * migrations exist, did they rebuild cleanly, did the database checks pass, and
 * (optionally) what does production still lack?" It writes one JSON file per
 * run to .helm/runtime/db-receipts/<sha>[-dirty].json (gitignored) and prints a
 * one-line summary.
 *
 * Read-only everywhere. Against the local stack it runs the same checks CI runs
 * (db lint, schema invariants, every pgTAP suite in one pg_prove run) plus the
 * local advisor ratchet. With --remote it adds one read of the production
 * migration ledger (`migration list --remote`, no writes, no confirmation). It
 * never applies anything: production migrations go through the owner-run
 * db-apply workflow.
 *
 * Usage:
 *   npm run db:receipt                 # local stack must be up (npm run db:local)
 *   npm run db:receipt -- --remote     # also compare with the production ledger
 *   npm run db:receipt -- --no-checks  # fingerprint only
 *
 * Exit: 0 every check passed; 1 a check failed; 2 could not run (no stack, no git).
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const CLI = process.env.SUPABASE_CLI ?? resolve(ROOT, 'node_modules/.bin/supabase');
const LOCAL_DB_URL =
  process.env.SUPABASE_LOCAL_DB_URL ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const MIGRATIONS_DIR = resolve(ROOT, 'supabase/migrations');
const RLS_TESTS_DIR = resolve(ROOT, 'supabase/tests/rls');
const OUT_DIR = resolve(ROOT, '.helm/runtime/db-receipts');

/** Migration files in apply order: `<timestamp>_name.sql` only (HELD.md and the like are not migrations). */
export function migrationFiles(names) {
  return names.filter((n) => /^\d{14}_.+\.sql$/.test(n)).sort();
}

/**
 * One hash over every migration's name and bytes, in apply order. Two checkouts
 * with the same fingerprint replay the same SQL; any rename, edit or new file
 * changes it.
 */
export function migrationFingerprint(entries) {
  const h = createHash('sha256');
  for (const { name, body } of entries) {
    h.update(name);
    h.update('\0');
    h.update(body);
    h.update('\0');
  }
  return h.digest('hex').slice(0, 16);
}

/** Versions present locally that the remote ledger lacks, from `migration list --output-format json`. */
export function pendingFromLedger(doc) {
  const rows = Array.isArray(doc?.migrations) ? doc.migrations : [];
  return rows.filter((m) => m.local && !m.remote).map((m) => m.local).sort();
}

/** The JSON document a CLI run printed, after any progress lines. */
function jsonDoc(text) {
  const m = /(^|\n)[ \t]*([[{])/.exec(text);
  if (!m) throw new Error('no JSON in CLI output');
  const i = m.index + m[0].length - 1;
  return JSON.parse(text.slice(i, text.lastIndexOf(m[2] === '[' ? ']' : '}') + 1));
}

function run(cmd, args, opts = {}) {
  const t0 = Date.now();
  const res = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...opts });
  return {
    status: res.error ? -1 : res.status,
    ms: Date.now() - t0,
    stdout: res.stdout ?? '',
    stderr: res.stderr ?? '',
  };
}

function git(args) {
  const r = run('git', args);
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} failed`);
  return r.stdout.trim();
}

/** The CI pgTAP step: every suite with _helpers.sql inlined, one pg_prove run. */
function pgtapCheck() {
  const dir = mkdtempSync(join(tmpdir(), 'helm-receipt-pgtap-'));
  const helpers = readFileSync(join(RLS_TESTS_DIR, '_helpers.sql'), 'utf8');
  let count = 0;
  for (const f of readdirSync(RLS_TESTS_DIR).filter((n) => n.endsWith('.sql') && n !== '_helpers.sql')) {
    const body = readFileSync(join(RLS_TESTS_DIR, f), 'utf8')
      .split('\n')
      .filter((l) => !/^\\i(r)? .*_helpers\.sql$/.test(l))
      .join('\n');
    writeFileSync(join(dir, f), `${helpers}\n${body}`);
    count += 1;
  }
  const r = run(CLI, ['test', 'db', dir]);
  const tests = /Tests=(\d+)/.exec(r.stdout)?.[1];
  return { ...r, detail: `${count} suites${tests ? `, ${tests} tests` : ''}` };
}

function main() {
  const argv = process.argv.slice(2);
  const withRemote = argv.includes('--remote');
  const withChecks = !argv.includes('--no-checks');

  let sha;
  let branch;
  let dirty;
  try {
    sha = git(['rev-parse', 'HEAD']);
    branch = git(['rev-parse', '--abbrev-ref', 'HEAD']);
    dirty = git(['status', '--porcelain', '--', 'supabase']).length > 0;
  } catch (err) {
    console.error(`db-receipt: ${err.message}`);
    return 2;
  }

  const names = migrationFiles(readdirSync(MIGRATIONS_DIR));
  const fingerprint = migrationFingerprint(
    names.map((name) => ({ name, body: readFileSync(join(MIGRATIONS_DIR, name)) })),
  );
  const latestLocal = names.at(-1)?.slice(0, 14) ?? null;
  const cliVersion = run(CLI, ['--version']).stdout.trim() || null;

  const receipt = {
    schema: 'helm.db-receipt/1',
    created_at: new Date().toISOString(),
    git: { sha, branch, supabase_dir_dirty: dirty },
    cli: { supabase: cliVersion },
    migrations: { count: names.length, latest: latestLocal, fingerprint },
    local: null,
    checks: [],
    production: null,
  };

  if (withChecks) {
    const ledger = run('psql', [
      LOCAL_DB_URL,
      '-Atc',
      'select max(version) from supabase_migrations.schema_migrations',
    ]);
    // psql may be absent; the CLI's local query is the fallback.
    let applied = ledger.status === 0 ? ledger.stdout.trim() : null;
    if (applied === null) {
      const q = run(CLI, [
        'db', 'query', '--read-only', '--agent', 'no', '--output-format', 'json',
        'select max(version) as v from supabase_migrations.schema_migrations',
      ]);
      try {
        const rows = jsonDoc(q.stdout);
        applied = (Array.isArray(rows) ? rows : rows.rows ?? [])[0]?.v ?? null;
      } catch {
        applied = null;
      }
    }
    if (applied === null) {
      console.error('db-receipt: the local stack did not answer. Start it with `npm run db:local`, or pass --no-checks.');
      return 2;
    }
    receipt.local = { latest_applied: applied, matches_checkout: applied === latestLocal };

    const checks = [
      ['db lint (public)', () => run(CLI, ['db', 'lint', '--schema', 'public'])],
      ['schema invariants', () => run('npm', ['run', '-s', 'db:drift:check'], { env: { ...process.env, DATABASE_URL: LOCAL_DB_URL } })],
      ['pgTAP RLS suites', pgtapCheck],
      ['advisor ratchet', () => run('node', ['scripts/db/local-db-checks.mjs'])],
    ];
    for (const [name, fn] of checks) {
      const r = fn();
      receipt.checks.push({ name, ok: r.status === 0, exit: r.status, ms: r.ms, ...(r.detail ? { detail: r.detail } : {}) });
    }
  }

  if (withRemote) {
    const r = run(CLI, ['migration', 'list', '--output-format', 'json', '--remote']);
    try {
      const doc = jsonDoc(r.stdout);
      const pending = pendingFromLedger(doc);
      receipt.production = {
        target: doc.target?.environment ?? null,
        pending,
        this_checkout_applied: latestLocal !== null && !pending.includes(latestLocal),
      };
    } catch {
      receipt.production = { error: `could not read the production ledger (exit ${r.status})` };
    }
  }

  mkdirSync(OUT_DIR, { recursive: true });
  const file = join(OUT_DIR, `${sha.slice(0, 12)}${dirty ? '-dirty' : ''}.json`);
  writeFileSync(file, `${JSON.stringify(receipt, null, 2)}\n`);

  const failed = receipt.checks.filter((c) => !c.ok);
  const parts = [
    `${sha.slice(0, 9)}${dirty ? '+dirty' : ''}`,
    `${names.length} migrations (fp ${fingerprint})`,
    receipt.local ? `local at ${receipt.local.latest_applied}${receipt.local.matches_checkout ? '' : ' (BEHIND checkout)'}` : null,
    withChecks ? `checks ${receipt.checks.length - failed.length}/${receipt.checks.length}` : null,
    receipt.production?.pending
      ? `production ${receipt.production.this_checkout_applied ? 'has' : 'LACKS'} ${latestLocal}` +
        (receipt.production.pending.length ? ` (${receipt.production.pending.length} older local versions not in its ledger)` : '')
      : receipt.production?.error ?? null,
  ].filter(Boolean);
  console.log(`db-receipt: ${parts.join(' · ')}`);
  for (const c of failed) console.log(`  FAIL ${c.name} (exit ${c.exit})`);
  console.log(`  ${file.replace(`${ROOT}/`, '')}`);
  return failed.length > 0 || (receipt.local && !receipt.local.matches_checkout) ? 1 : 0;
}

if (process.argv[1] !== undefined && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  process.exit(main());
}
