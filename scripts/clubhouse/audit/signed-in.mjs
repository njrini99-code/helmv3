#!/usr/bin/env node
// One command to a signed-in Clubhouse: a local `next dev` on STAGING, three fresh demo sessions, and Claude started
// with the audit browsers already signed in (player and coach on the phone, coach on the desk).
//
//   node scripts/clubhouse/audit/signed-in.mjs            # server + sessions, then Claude in audit mode
//   node scripts/clubhouse/audit/signed-in.mjs --smoke    # server + sessions, open every Clubhouse tab once per role, stop
//   node scripts/clubhouse/audit/signed-in.mjs --no-claude  # server + sessions, keep the server running until Ctrl-C
//   --port <n>    default 3200
//
// The dev server gets a built environment, never the env files: every key from .env* is blanked (the same allowlist
// as the screen sweep), then staging's URL, publishable key and admin key are set (the admin key comes from the
// signed-in Supabase CLI via session.mjs, proved to be staging's, never printed; owner's choice, 2026-12-01). So no
// email, push, AI or payment key and no production key reaches it, and .env.development.local (which may name
// production) cannot fill a gap. It refuses to start unless the Supabase URL it would use is staging's.
// Staging is refreshed from production, and signed-in pages write when opened (docs/clubhouse/audit/WRITES-ON-OPEN.md).
//
// Sessions: .auth/staging-player.json, .auth/staging-coach.json, .auth/staging-coach-desktop.json (one file per
// browser: Supabase rotates refresh tokens, so two browsers on one file sign each other out). Minted by session.mjs;
// no password is typed or read.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runGuardedDev } from '../../lib/dev-memory-guard.mjs';
import { blankedEnv } from '../../screens/sweep.mjs';
import { STAGING_URL, stagingKeys } from './session.mjs';
import { attachStagingGuard, STAGING_REF } from './staging-guard.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const port = Number(args[args.indexOf('--port') + 1]) || 3200;
const base = `http://127.0.0.1:${port}`;

export const SESSIONS = [
  { role: 'player', out: '.auth/staging-player.json', verify: 'none' },
  { role: 'coach', out: '.auth/staging-coach.json', verify: 'none' },
  { role: 'coach', out: '.auth/staging-coach-desktop.json', verify: 'none' },
];

/** The dev server's environment: env files blanked, staging only. Throws unless it names staging. */
export function stagingEnv({ pub, secret }, from = process.env, root = ROOT) {
  const env = blankedEnv(from, root);
  // Any server key from the shell is refused below; the only one the server gets is staging's, set after the check.
  Object.assign(env, {
    NEXT_PUBLIC_SUPABASE_URL: STAGING_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: pub,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: pub,
    NEXT_PUBLIC_APP_URL: base,
    NEXT_PUBLIC_SITE_URL: base,
  });
  if (!String(env.NEXT_PUBLIC_SUPABASE_URL).includes(STAGING_REF)) throw new Error('refusing: the dev server would not point at staging');
  for (const [k, v] of Object.entries(env)) if (/SERVICE_ROLE|SECRET/.test(k) && v) throw new Error(`refusing: ${k} would reach the dev server`);
  // Staging's admin key (session.mjs proved it against staging's own API): the coach and player entry checks read
  // with the admin client, so without it a signed-in coach lands on /golf/coach/pending.
  if (secret) env.SUPABASE_SECRET_KEY = secret;
  return env;
}

/** Every Clubhouse tab, from the shell's own nav (coach and player lists, plus Practice, Tournaments, Settings). */
export function clubhouseTabs(navSource = readFileSync(join(ROOT, 'src/clubhouse/shell/nav.ts'), 'utf8')) {
  return [...new Set([...navSource.matchAll(/href: '(\/golf\/dashboard[^'?#]*)/g)].map((m) => m[1]))].sort();
}

async function waitFor(url, ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
  throw new Error(`dev server did not answer ${url} within ${ms / 1000}s`);
}

async function smoke() {
  const require = createRequire(join(ROOT, 'package.json'));
  const pw = require('playwright');
  const day = new Date().toLocaleDateString('en-CA');
  const out = join(process.env.HOME, 'helm-audit-runs', `${day}-signed-in-smoke`);
  mkdirSync(out, { recursive: true });
  const tabs = clubhouseTabs();
  const browser = await pw.webkit.launch();
  const rows = [];
  try {
    for (const { role, file } of [
      { role: 'coach', file: '.auth/staging-coach.json' },
      { role: 'player', file: '.auth/staging-player.json' },
    ]) {
      const context = await browser.newContext({ ...pw.devices['iPhone 17 Pro'], storageState: join(ROOT, file) });
      attachStagingGuard(context, { block: true });
      for (const tab of tabs) {
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message.slice(0, 160)));
        let status = null;
        try {
          status = (await page.goto(`${base}${tab}`, { waitUntil: 'networkidle', timeout: 90_000 }))?.status() ?? null;
        } catch (e) {
          errors.push(`navigation: ${e.message.split('\n')[0]}`);
        }
        const landed = new URL(page.url()).pathname;
        const shot = join(out, `${role}${tab.replaceAll('/', '_')}.png`);
        await page.screenshot({ path: shot }).catch(() => {});
        // A tab that redirects elsewhere (sign-in, /golf/coach/pending when the server cannot resolve the coach) did
        // not render; only landing on the tab itself, or a page under it, counts.
        const ok = status !== null && status < 400 && (landed === tab || landed.startsWith(`${tab}/`)) && !errors.length;
        rows.push({ role, tab, status, landed, errors, ok, shot });
        console.log(`${ok ? 'ok  ' : 'FAIL'} ${role.padEnd(6)} ${tab}${landed !== tab ? ` -> ${landed}` : ''}${status ? ` (${status})` : ''}${errors.length ? `  ${errors[0]}` : ''}`);
        await page.close();
      }
      await context.close();
    }
  } finally {
    await browser.close();
  }
  writeFileSync(join(out, 'results.json'), `${JSON.stringify({ base, at: new Date().toISOString(), rows }, null, 2)}\n`);
  const bad = rows.filter((r) => !r.ok).length;
  console.log(`\n${rows.length - bad}/${rows.length} tab visits ok. Screenshots and results: ${out}`);
  return bad;
}

async function main() {
  if (flag('--help') || flag('-h')) {
    console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 19).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
    return 0;
  }
  const env = stagingEnv(await stagingKeys());
  console.log(`Starting next dev on ${base} against staging (${STAGING_REF}); first compile takes a minute.`);
  // Restarted on the same port past HELM_DEV_MAX_GB (default 5): an audit walk compiles every route it opens.
  const server = runGuardedDev({
    command: join(ROOT, 'node_modules/.bin/next'),
    args: ['dev', '--webpack', '--hostname', '127.0.0.1', '--port', String(port)],
    cwd: ROOT,
    env,
    echo: false,
  });
  const stop = () => server.stop('SIGTERM');
  // Ctrl-C reaches the whole terminal process group: while Claude runs it is Claude's (it interrupts a turn), so the
  // server must not die with it. Otherwise it stops the server.
  let claudeRunning = false;
  process.on('SIGINT', () => {
    if (claudeRunning) return;
    stop();
    process.exit(130);
  });
  try {
    await waitFor(`${base}/manifest.json`, 240_000);
    for (const s of SESSIONS) {
      execFileSync(process.execPath, [join(ROOT, 'scripts/clubhouse/audit/session.mjs'), '--role', s.role, '--base', base, '--out', s.out, '--verify', s.verify], {
        cwd: ROOT,
        stdio: ['ignore', 'inherit', 'inherit'],
      });
    }
    if (flag('--smoke')) return (await smoke()) ? 1 : 0;
    if (flag('--no-claude')) {
      console.log(`Signed in. Server running on ${base}; Ctrl-C to stop.`);
      await new Promise((resolve) => server.onExit(resolve));
      return 0;
    }
    console.log(`Signed in. Starting Claude in audit mode; open ${base}/golf/dashboard in the audit browsers.`);
    claudeRunning = true;
    // Not --strict-mcp-config: it drops the claude.ai connectors, and the audit needs Sentry's real-user speed data.
    // The audit config's servers win over .mcp.json's of the same name; the no-prod-in-audit hook pins Supabase to
    // staging and keeps Sentry and Vercel read-only.
    const claude = spawn('claude', ['--mcp-config', '.claude/audit.mcp.json'], {
      cwd: ROOT,
      env: { ...process.env, HELM_AUDIT: '1', HELM_AUDIT_BASE: base },
      stdio: 'inherit',
    });
    return await new Promise((resolve) => claude.on('exit', (code) => resolve(code ?? 0)));
  } finally {
    stop();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main()
    .then((code) => process.exit(code))
    .catch((e) => {
      console.error(`signed-in: ${e.message}`);
      process.exit(e.code === 2 ? 2 : 1);
    });
}
