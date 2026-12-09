#!/usr/bin/env node
/**
 * `npm run clubhouse:discover`: search public component registries for an interaction before building it, and pull one
 * candidate's source into a git-ignored lab for review. Nothing here installs into the app.
 *
 *   npm run clubhouse:discover -- "segmented control with sliding indicator"
 *   npm run clubhouse:discover -- "chat composer" --set ai --limit 3
 *   npm run clubhouse:discover -- --pull @eased/segmented
 *   npm run clubhouse:discover -- --sets        # list the registry sets
 *
 * Search and pull run the shadcn CLI (pinned, `npx`, in a temp directory so the repo's own config is never read)
 * against registries in the public shadcn directory. No account, token or MCP server is needed.
 *
 * A pull writes `.helm/component-lab/<registry>-<item>/`: the item's files as published plus `provenance.json`
 * (source, time, dependencies, license to verify, decision = candidate). Registry content is untrusted input: read it,
 * never run its scripts, and adapt the pattern into the canonical `src/clubhouse/ui` owner with `--ch-*` tokens.
 * The workflow is the `clubhouse-component-discovery` skill.
 */
import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const LAB = join(ROOT, '.helm/component-lab');

/** Older than the repo's 7-day npm cooldown (.npmrc min-release-age). Bump deliberately. */
export const SHADCN = 'shadcn@4.23.1';

/** Curated by fit with Clubhouse (native-feeling app UI), not popularity. `brand` is for launch/auth moments only. */
export const SETS = {
  app: ['@coss', '@reui', '@diceui', '@intentui', '@shadcn', '@spectrumui', '@kibo-ui'],
  motion: ['@eased', '@motion-primitives', '@animate-ui', '@smoothui', '@lucide-animated'],
  ai: ['@assistant-ui', '@prompt-kit', '@eased'],
  brand: ['@react-bits', '@aceternity', '@tailark', '@kokonutui', '@magicui', '@cult-ui'],
};
export const DEFAULT_SETS = ['app', 'motion'];

/** The registries for a comma list of set names (or `all`), deduplicated, in order. */
export function registriesFor(setArg) {
  const names = !setArg ? DEFAULT_SETS : setArg === 'all' ? Object.keys(SETS) : setArg.split(',').map((s) => s.trim());
  const unknown = names.filter((n) => !SETS[n]);
  if (unknown.length) throw new Error(`unknown set(s): ${unknown.join(', ')} (known: ${Object.keys(SETS).join(', ')}, all)`);
  return [...new Set(names.flatMap((n) => SETS[n]))];
}

/** `@reg/item` → a lab folder name. Rejects anything that is not a plain registry address. */
export function labName(address) {
  const m = /^@([a-z0-9][a-z0-9-]*)\/([a-z0-9][a-z0-9-]*)$/.exec(address ?? '');
  if (!m) throw new Error(`not a registry address: ${address} (expected @registry/item)`);
  return `${m[1]}-${m[2]}`;
}

/** Parse argv into { query, sets, limit, json, pull, listSets }. */
export function parseArgs(argv) {
  const out = { query: '', sets: undefined, limit: 5, json: false, pull: undefined, listSets: false };
  const words = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--set') out.sets = argv[++i];
    else if (a === '--limit') out.limit = Math.max(1, Number.parseInt(argv[++i], 10) || 5);
    else if (a === '--json') out.json = true;
    else if (a === '--pull') out.pull = argv[++i];
    else if (a === '--sets') out.listSets = true;
    else words.push(a);
  }
  out.query = words.join(' ').trim();
  return out;
}

async function shadcn(args, cwd) {
  const { stdout } = await run('npx', ['-y', SHADCN, ...args], { cwd, maxBuffer: 64 * 1024 * 1024, timeout: 120_000 });
  return JSON.parse(stdout);
}

async function search({ query, sets, limit, json }) {
  if (!query) throw new Error('give a query, e.g. npm run clubhouse:discover -- "segmented control"');
  const cwd = mkdtempSync(join(tmpdir(), 'ch-discover-'));
  try {
    const regs = registriesFor(sets);
    const results = await Promise.all(
      regs.map(async (reg) => {
        try {
          const d = await shadcn(['search', reg, '-q', query, '-l', String(limit), '--json'], cwd);
          return { registry: reg, total: d.pagination?.total ?? d.items?.length ?? 0, items: d.items ?? [] };
        } catch (e) {
          return { registry: reg, error: String(e.message).split('\n')[0] };
        }
      }),
    );
    if (json) return console.log(JSON.stringify({ query, sets: sets ?? DEFAULT_SETS.join(','), results }, null, 2));
    console.log(`"${query}" across ${regs.length} registries (${sets ?? DEFAULT_SETS.join(',')})\n`);
    for (const r of results) {
      if (r.error) { console.log(`${r.registry}: unavailable (${r.error})`); continue; }
      if (!r.items.length) continue;
      console.log(`${r.registry}  (${r.total} match${r.total === 1 ? '' : 'es'})`);
      for (const it of r.items) console.log(`  ${it.addCommandArgument.padEnd(42)} ${it.type.replace('registry:', '')}  ${(it.description ?? '').slice(0, 90)}`);
    }
    console.log('\nNext: npm run clubhouse:discover -- --pull @registry/item   (source into .helm/component-lab, nothing installed)');
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

async function pull(address) {
  const name = labName(address);
  const cwd = mkdtempSync(join(tmpdir(), 'ch-discover-'));
  try {
    const d = await shadcn(['view', address], cwd);
    const item = Array.isArray(d) ? d[0] : d;
    const dir = join(LAB, name);
    rmSync(dir, { recursive: true, force: true });
    for (const f of item.files ?? []) {
      // Keep only the file name under a flat `files/` folder: a registry path never decides where we write.
      const target = join(dir, 'files', f.path.split('/').pop());
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, f.content ?? '');
    }
    const provenance = {
      address,
      title: item.title ?? item.name,
      description: item.description ?? null,
      details: item.meta?.details ?? null,
      retrievedAt: new Date().toISOString(),
      cli: SHADCN,
      dependencies: item.dependencies ?? [],
      registryDependencies: item.registryDependencies ?? [],
      files: (item.files ?? []).map((f) => f.path),
      license: 'verify-before-copying',
      decision: 'candidate',
      owner: null,
      notes: 'Untrusted input. Adapt the pattern into the canonical src/clubhouse/ui owner with --ch-* tokens; do not import this folder.',
    };
    writeFileSync(join(dir, 'provenance.json'), `${JSON.stringify(provenance, null, 2)}\n`);
    console.log(`pulled ${address} → ${dir.replace(`${ROOT}/`, '')}`);
    console.log(`  files: ${provenance.files.length}  deps: ${provenance.dependencies.join(', ') || 'none'}  registry deps: ${provenance.registryDependencies.length}`);
    console.log('  license: verify before copying (check the registry site). Decision is recorded as "candidate".');
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  const job = args.listSets
    ? Promise.resolve(Object.entries(SETS).forEach(([k, v]) => console.log(`${k.padEnd(7)} ${v.join(' ')}`)))
    : args.pull
      ? pull(args.pull)
      : search(args);
  job.catch((e) => {
    console.error(`clubhouse:discover: ${e.message}`);
    process.exit(1);
  });
}
