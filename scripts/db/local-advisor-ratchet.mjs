#!/usr/bin/env node
/**
 * local-advisor-ratchet.mjs: Supabase's own advisors, run on every migration PR.
 *
 * WHY THIS EXISTS
 *
 * The weekly job (advisor-ratchet.mjs, db-advisors.yml) reads production's
 * advisors, so it reports a problem only after a migration has been applied.
 * Four views that bypass row-level security reached production that way. This
 * script runs the same lints (`supabase db advisors`, CLI 3.x) on the stack
 * CI's supabase job has just rebuilt from the PR's migrations, before anything
 * is applied anywhere.
 *
 * WHAT IT ENFORCES
 *
 * Every WARN or ERROR finding has a stable `cacheKey` (lint name plus the
 * object it is about). The baseline lists the keys main's migrations already
 * produce. A key the PR adds fails the job, with the advisor's own detail and
 * remediation link. Keys that disappear are reported, and `--update` writes
 * the smaller baseline; it refuses while a new key is present, so the baseline
 * can only shrink.
 *
 * Usage:
 *   node scripts/db/local-advisor-ratchet.mjs            # run the advisors on the local stack and compare
 *   node scripts/db/local-advisor-ratchet.mjs --input f  # compare a saved `--output-format json` result
 *   node scripts/db/local-advisor-ratchet.mjs --update   # write the baseline (only when nothing is new)
 *
 * Exit codes: 0 no new finding; 1 a new finding (or no baseline); 2 the
 * advisors could not run or their output could not be read.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { helpOnly } from '../lib/cli-guard.mjs';

helpOnly({
  name: 'scripts/db/local-advisor-ratchet.mjs',
  summary:
    'Runs the Supabase advisors on the local stack and fails when a migration adds a WARN or ERROR finding not in the baseline. Read-only against the database.',
});

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const BASELINE_PATH = resolve(ROOT, 'config/baselines/local-advisor-baseline.json');
const UPDATE = process.argv.includes('--update');
const inputIndex = process.argv.indexOf('--input');
const INPUT = inputIndex > -1 ? process.argv[inputIndex + 1] : null;
const GATED_LEVELS = new Set(['WARN', 'ERROR']);
const TEST_ONLY_SCHEMAS = new Set(['tests']);

function supabaseCli() {
  const local = resolve(ROOT, 'node_modules/.bin/supabase');
  return existsSync(local) ? local : 'supabase';
}

function readAdvisors() {
  let raw;
  if (INPUT) {
    raw = readFileSync(INPUT, 'utf8');
  } else {
    try {
      raw = execFileSync(
        supabaseCli(),
        ['db', 'advisors', '--type', 'all', '--level', 'warn', '--output-format', 'json'],
        { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 },
      );
    } catch (error) {
      console.error('local-advisor-ratchet: `supabase db advisors` failed. Is the local stack running?');
      console.error(String(error?.stderr || error?.message || error).slice(0, 2000));
      process.exit(2);
    }
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    console.error('local-advisor-ratchet: the advisors output was not JSON.');
    console.error(raw.slice(0, 2000));
    process.exit(2);
  }
  if (parsed?.target && parsed.target.kind !== 'local') {
    console.error(`local-advisor-ratchet: refusing a non-local target (${JSON.stringify(parsed.target)}).`);
    process.exit(2);
  }
  const results = Array.isArray(parsed) ? parsed : parsed?.results;
  if (!Array.isArray(results)) {
    console.error('local-advisor-ratchet: no `results` array in the advisors output.');
    process.exit(2);
  }
  /** @type {Map<string, {name: string, level: string, detail: string, remediation: string}>} */
  const findings = new Map();
  for (const item of results) {
    if (!GATED_LEVELS.has(item?.level)) continue;
    // The pgTAP helpers create functions in a `tests` schema that outlive a
    // suite run; it exists only on a stack the tests have run against.
    if (TEST_ONLY_SCHEMAS.has(item?.metadata?.schema)) continue;
    const key = item.cacheKey || `${item.name}:${JSON.stringify(item.metadata ?? {})}`;
    findings.set(key, {
      name: String(item.name),
      level: String(item.level),
      detail: String(item.detail ?? '').replace(/\\`/g, '`'),
      remediation: String(item.remediation ?? ''),
    });
  }
  return findings;
}

function readBaseline() {
  if (!existsSync(BASELINE_PATH)) return null;
  const data = JSON.parse(readFileSync(BASELINE_PATH, 'utf8'));
  return new Map(Object.entries(data.findings ?? {}));
}

function writeBaseline(findings) {
  const sorted = Object.fromEntries(
    [...findings.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, f]) => [key, `${f.level} ${f.name}`]),
  );
  const out = {
    $note:
      'WARN and ERROR findings of `supabase db advisors` on a stack rebuilt from main\'s migrations, by cacheKey. CI fails a migration PR that adds a key. May only shrink: run `node scripts/db/local-advisor-ratchet.mjs --update` after a fix removes keys.',
    updated_at: new Date().toISOString().slice(0, 10),
    count: findings.size,
    findings: sorted,
  };
  writeFileSync(BASELINE_PATH, `${JSON.stringify(out, null, 2)}\n`);
}

const current = readAdvisors();
const baseline = readBaseline();

if (!baseline) {
  if (UPDATE) {
    writeBaseline(current);
    console.log(`local-advisor-ratchet: wrote a baseline of ${current.size} finding(s).`);
    process.exit(0);
  }
  console.error('local-advisor-ratchet: no baseline. Run with --update to create one.');
  process.exit(1);
}

const added = [...current.entries()].filter(([key]) => !baseline.has(key));
const removed = [...baseline.keys()].filter((key) => !current.has(key));

if (added.length > 0) {
  console.error(`local-advisor-ratchet: ${added.length} new advisor finding(s) from this branch's migrations:\n`);
  for (const [, f] of added) {
    console.error(`  ${f.level} ${f.name}: ${f.detail}`);
    if (f.remediation) console.error(`    fix: ${f.remediation}`);
  }
  console.error('\nFix the migration. The baseline only shrinks; --update refuses while a finding is new.');
  process.exit(1);
}

if (UPDATE) {
  writeBaseline(current);
  console.log(`local-advisor-ratchet: baseline ${baseline.size} -> ${current.size} finding(s).`);
  process.exit(0);
}

if (removed.length > 0) {
  console.log(
    `local-advisor-ratchet: no new findings; ${removed.length} baseline finding(s) are gone. Run with --update to shrink the baseline.`,
  );
} else {
  console.log(`local-advisor-ratchet: no new findings (${current.size} in the baseline).`);
}
process.exit(0);
