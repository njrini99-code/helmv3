#!/usr/bin/env node
/**
 * Generates docs/generated/NPM_SCRIPTS.md: every `npm run` script in package.json, grouped by area, one line
 * each, so an agent can find a helper without reading package.json. The description comes from the header comment
 * of the file the script runs; SUMMARY below covers scripts with no such file or comment, and WARN marks scripts that
 * act outside this machine (send email, write a remote database).
 *
 *   node scripts/knowledge/gen-npm-scripts.mjs           write the file
 *   node scripts/knowledge/gen-npm-scripts.mjs --check   exit 1 when the file is stale
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = 'docs/generated/NPM_SCRIPTS.md';

/** Scripts whose own file has no usable header comment, or that run a tool directly. */
export const SUMMARY = {
  dev: 'Local dev server on staging (refuses production; `dev:prod` is the deliberate way to real data).',
  'dev:prod': 'Dev server on production data from `.env.dev-prod.local`. Only when Nick asks.',
  'env:staging': 'Point `.env.local` at staging; `--check` reports which project it names.',
  build: 'Production build (minutes: run it in the background to a log).',
  start: 'Serve the last production build.',
  lint: 'ESLint on the repo.',
  typecheck: 'Full TypeScript check with `tsc` (slow; `typecheck:fast` uses tsgo).',
  test: 'Full unit suite (vitest).',
  'test:file': 'Unit tests for the given paths only.',
  'test:e2e': 'Playwright e2e suite.',
  'test:e2e:ui': 'Playwright e2e suite in the UI runner.',
  'test:e2e:headed': 'Playwright e2e suite with a visible browser.',
  'test:e2e:debug': 'Playwright e2e suite under the inspector.',
  'test:ui': 'Vitest UI.',
  'test:run': 'Vitest once, no watch.',
  analyze: 'Bundle analyzer build.',
  'typecheck:functions': 'Deno type check of the Supabase edge functions against the frozen lock.',
  'typecheck:functions:relock': 'Refresh the edge functions\' Deno lock (7-day minimum dependency age).',
  vc: 'Vercel CLI scoped to the team. Read-only unless Nick asks; deploys ask first.',
  check: 'Typecheck, then lint.',
  preflight: 'A local subset of the static gates (typecheck, lint, ratchets, drift checks, guards). Not the CI set.',
  'check:changed': 'Inner loop: lint and typecheck the changed files and run their related tests.',
  'clubhouse:quality': 'Clubhouse presentation gate (Playwright, Chromium and WebKit). Heavy: prefer CI or your own dev server.',
  'clubhouse:quality:full': 'The presentation gate across every screen and state.',
  'clubhouse:tools': 'Check the Clubhouse UI tooling (DevTools MCP, shadcn, React DevTools); `:setup` writes the MCP config.',
  'clubhouse:profile': 'Open the standalone React DevTools profiler.',
  'seed:baseball:demo': 'Seed the BaseballHelm demo program (roster, lifting, surfaces) and verify its coverage. Writes to the database `.env.local` names.',
  'seed:baseball:ci': 'Seed BaseballHelm demo data for CI.',
  'db:lint:functions': 'plpgsql_check over every database function (local stack; `npm run db:local` first).',
  'knowledge:context': 'Build a context pack: the docs and code an agent should read for the changed files.',
  'knowledge:map': 'Map changed files to the features they belong to.',
  'knowledge:report': 'Summarize the knowledge checks for a workflow run.',
  'knowledge:world-model': 'Regenerate docs/generated/WORLD_MODEL.md and .json.',
  'knowledge:bench': 'Retrieval benchmark: can an agent find the right doc for known questions.',
  lighthouse: 'Lighthouse CI against the configured pages.',
  'check:env': 'Report required environment variables that are missing.',
  'ui:auth': 'Mint the signed-in states the UI screenshot suite uses.',
  'vercel:security': 'Vercel security findings for the team (read-only).',
  'vercel:firewall': 'Vercel firewall overview (read-only).',
  'vercel:doctor': 'Vercel CLI self-check.',
  'vercel:docs': 'Search Vercel docs from the CLI.',
};

/** Scripts that reach outside this machine in a way that needs Nick's word first. */
export const WARN = {
  'golf:coach-welcome': 'SENDS EMAIL to a real coach: only when Nick asks.',
  'dev:prod': 'Production data.',
  'db:apply': 'Applies migrations: production is Nick\'s.',
};

const AREAS = [
  ['Develop and build', /^(dev|start|build|analyze|env:|ios:|vc$|cap)/],
  ['Tests', /^(test|verify:|e2e)/],
  ['Type, lint and code checks', /^(typecheck|lint|check:|format|knip|orphans|routes|sql:|semgrep|madge)/],
  ['Database and seeds', /^(db:|schema|seed|golf:demo|trace:db|audit:)/],
  ['Clubhouse and UI', /^(clubhouse|ui:|baseball:route|design|visual)/],
  ['Docs, knowledge and generators', /^(docs|knowledge|enforcement|tool-authority|helm-os|contract|flags|coachhelm|markdown|memory)/],
  ['Release, Vercel and production', /^(release|risk|vercel|deploy|pr:|sentry|diagnostics|flight)/],
  ['Worktrees and repo hygiene', /^(worktree|workspace|repo|janitor|gates|doctor|control-plane|routines|triage|scorecard|deps)/],
  ['Phone and native', /^(phone|ios|android|native)/],
];

function areaOf(name) {
  for (const [area, re] of AREAS) if (re.test(name)) return area;
  return 'Other';
}

/** The first sentence of the header comment of the file a script runs, or null. */
export function headerSummary(command, readText = (p) => (existsSync(p) ? readFileSync(p, 'utf8') : null)) {
  const m = command.match(/((?:scripts|e2e|supabase|tools)\/[\w./-]+\.(?:mjs|cjs|js|mts|ts|sh|py))/);
  if (!m) return null;
  const text = readText(join(ROOT, m[1]));
  if (!text) return null;
  const head = text.slice(0, 4000).replace(/^#!.*\n/, '');
  const block = head.match(/^\s*\/\*\*?([\s\S]*?)\*\//);
  const lines = block
    ? block[1].split('\n').map((l) => l.replace(/^\s*\*\s?/, '').trim())
    : head.split('\n').map((l) => l.trim()).filter((l, i, a) => a.slice(0, i + 1).every((x) => /^(\/\/|#)/.test(x)))
      .map((l) => l.replace(/^(\/\/|#)\s?/, '').trim());
  const para = [];
  for (const l of lines) {
    if (!l) { if (para.length) break; continue; }
    if (/^(usage|run|example)s?:/i.test(l) || /^@/.test(l)) break;
    para.push(l);
  }
  if (!para.length) return null;
  let s = para.join(' ')
    .replace(/^`?npm run [\w:.-]+`?\s*[—–:-]+\s*/, '')
    .replace(/^[\w./-]+\.(?:mjs|cjs|js|ts|sh|py)\s*[—–:-]+\s*/, '');
  const stop = s.search(/[.!?](\s|$)/);
  if (stop >= 8) s = s.slice(0, stop + 1);
  s = s.charAt(0).toUpperCase() + s.slice(1);
  if (s.length > 160) s = `${s.slice(0, 157).trimEnd()}…`;
  return s.replace(/\|/g, '\\|');
}

export function render(scripts) {
  const groups = new Map();
  for (const [name, command] of Object.entries(scripts)) {
    const area = areaOf(name);
    if (!groups.has(area)) groups.set(area, []);
    let desc = SUMMARY[name] ?? headerSummary(command) ?? '';
    if (!desc) {
      const refs = [...command.matchAll(/npm run ([\w:.-]+)/g)].map((r) => `\`${r[1]}\``);
      desc = refs.length ? `Runs ${refs.join(', ')}.` : `\`${command.slice(0, 90).replace(/\|/g, '\\|')}\``;
    }
    if (WARN[name]) desc = `**${WARN[name]}** ${desc}`;
    groups.get(area).push(`| \`${name}\` | ${desc} |`);
  }
  const order = [...AREAS.map(([a]) => a), 'Other'].filter((a) => groups.has(a));
  const out = [
    '# npm scripts',
    '',
    '<!-- GENERATED by scripts/knowledge/gen-npm-scripts.mjs — do not edit. -->',
    '<!-- Regenerate: npm run knowledge:npm-scripts -->',
    '',
    `Every script in \`package.json\` (${Object.keys(scripts).length}), by area. Each line comes from`,
    'the header comment of the file the script runs. Read the file (or its',
    '`--help`) before running anything that writes. Sub-steps that another',
    'script calls are listed too.',
    '',
  ];
  for (const area of order) {
    out.push(`## ${area}`, '', '| Script | What it does |', '| --- | --- |', ...groups.get(area), '');
  }
  return `${out.join('\n').trimEnd()}\n`;
}

function main() {
  const scripts = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).scripts;
  const next = render(scripts);
  const path = join(ROOT, OUT);
  const current = existsSync(path) ? readFileSync(path, 'utf8') : '';
  if (process.argv.includes('--check')) {
    if (current !== next) {
      console.error(`${OUT} is stale. Run: npm run knowledge:npm-scripts`);
      process.exit(1);
    }
    console.log(`${OUT} is current (${Object.keys(scripts).length} scripts).`);
    return;
  }
  writeFileSync(path, next);
  console.log(`wrote ${OUT} (${Object.keys(scripts).length} scripts)`);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
