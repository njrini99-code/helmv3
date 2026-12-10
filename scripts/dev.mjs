#!/usr/bin/env node
/**
 * `npm run dev`: next dev on a port that belongs to this checkout.
 *
 *   npm run dev                   port derived from the worktree name (3001..3099);
 *                                 the canonical checkout keeps 3000
 *   PORT=3217 npm run dev         an explicit PORT wins
 *   npm run dev -- -p 3100        so does an explicit -p / --port
 *   npm run dev -- -H 0.0.0.0     other next flags pass straight through
 *   npm run dev -- --webpack      webpack instead of Turbopack (the default since 2026-12-03)
 *   HELM_DEV_FORCE=1 npm run dev  start even beside two dev servers in use (it refuses otherwise)
 *
 * Before it starts, it stops this machine's dev servers that nobody has used for an hour (scripts/dev-stop-idle.mjs).
 *
 * The chosen port is logged on the first line. If it is already taken (hash
 * collision with another worktree, or something else on the machine) the next
 * free port in range is used instead of failing, and the log says so.
 * Playwright pins PORT=3000 itself, and `npm run ios:dev` reads the same
 * function (scripts/lib/dev-port.mjs).
 *
 * Webpack dev keeps every compiled route in memory, so the server is restarted
 * on the same port when its footprint passes HELM_DEV_MAX_GB (default 5, 0 =
 * off) while nothing is compiling (scripts/lib/dev-memory-guard.mjs).
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { totalmem } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runGuardedDev } from './lib/dev-memory-guard.mjs';
import { effectiveSupabaseUrl, PROD_REF } from './lib/env-files.mjs';
import { liveDevServers } from './dev-stop-idle.mjs';
import { DEV_IDLE_MS, devBundlerArgs, devMaxOthers, otherServersWarning, planDevStart, pressureRefuses } from './lib/dev-memory.mjs';
import { devPort, nextPort, PORT_MIN } from './lib/dev-port.mjs';

const args = process.argv.slice(2);
const explicit = args.some((a) => a === '-p' || a === '--port' || a.startsWith('--port='));

function free(port) {
  return new Promise((resolveFree) => {
    const server = createServer();
    server.once('error', () => resolveFree(false));
    server.once('listening', () => server.close(() => resolveFree(true)));
    server.listen(port, '0.0.0.0');
  });
}

async function choose() {
  const first = devPort();
  if (process.env.PORT) return { port: first, note: 'from PORT' };
  if (await free(first)) return { port: first, note: first === 3000 ? 'canonical checkout' : 'from the worktree name' };
  let candidate = first;
  for (let i = 0; i < 100; i += 1) {
    candidate = candidate >= 3000 && candidate < 3100 ? nextPort(candidate) : PORT_MIN;
    if (await free(candidate)) return { port: candidate, note: `${first} was busy` };
  }
  return { port: first, note: `${first} is busy and no free port was found in range; next will pick its own` };
}

// Turbopack, as `npm run build` and production use: measured 2026-12-03 on ten Clubhouse pages, its process tree peaked
// at 6.6 GB where webpack's peaked at 8.4 GB, and it compiled faster (scripts/lib/dev-memory.mjs).
// `npm run dev -- --webpack` still runs webpack.
const nextArgs = ['dev', ...devBundlerArgs(args)];
let note = 'from your -p flag';
if (!explicit) {
  const chosen = await choose();
  note = chosen.note;
  nextArgs.push('-p', String(chosen.port));
  console.error(`[dev] http://localhost:${chosen.port}  (${note})`);
} else {
  console.error(`[dev] using the port in your arguments (${note})`);
}

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// Local development reads staging (owner, 2026-12-09). Refuse to start against production unless `npm run dev:prod`
// asked for it on purpose (it sets HELM_DEV_PROD=1 and passes .env.dev-prod.local).
{
  const { url, from } = effectiveSupabaseUrl(ROOT);
  if (url.includes(PROD_REF) && process.env.HELM_DEV_PROD !== '1') {
    console.error(
      `[dev] Refusing to start: NEXT_PUBLIC_SUPABASE_URL from ${from} points at the PRODUCTION database.\n` +
        '[dev] Local development reads staging. Run `npm run env:staging` to rebuild .env.local for staging, or\n' +
        '[dev] `npm run dev:prod` when you mean to work against real data.',
    );
    process.exit(1);
  }
  if (process.env.HELM_DEV_PROD === '1') console.log('[dev] PRODUCTION database: everything this server writes is real.');
}

/** The kernel's memory pressure level (1 normal, 2 warning, 4 critical); 1 off macOS or when unreadable. */
function pressureLevel() {
  if (process.platform !== 'darwin') return 1;
  const r = spawnSync('sysctl', ['-n', 'kern.memorystatus_vm_pressure_level'], { encoding: 'utf8' });
  const n = Number(String(r.stdout ?? '').trim());
  return r.status === 0 && Number.isFinite(n) && n > 0 ? n : 1;
}

// Other dev servers on this machine (scripts/lib/dev-memory.mjs): stop the ones idle for an hour, and do not start beside
// another one in use on a 16 GB machine (two on a bigger one), since each is a 6-8 GB process; nor under critical memory
// pressure. Skipped in CI.
if (!process.env.CI) {
  const force = process.env.HELM_DEV_FORCE === '1';
  const plan = planDevStart(liveDevServers({ thresholdMs: DEV_IDLE_MS }), { maxOthers: devMaxOthers(totalmem()), force });
  for (const pid of plan.stop) {
    try {
      process.kill(pid, 'SIGTERM');
      console.error(`[dev] stopped pid ${pid}: a dev server nobody has used for an hour`);
    } catch {
      /* gone already */
    }
  }
  const warning = otherServersWarning(plan.busy, { refuse: plan.refuse });
  if (warning) console.error(warning);
  if (plan.refuse) process.exit(1);
  if (pressureRefuses(pressureLevel(), { force })) {
    console.error(
      '[dev] Memory pressure is critical, and a dev server adds 4-6 GB on its first page, which is how this Mac has frozen.\n' +
        '[dev] Close something first (another dev server, a type-check, browser tabs), or HELM_DEV_FORCE=1 starts it anyway.',
    );
    process.exit(1);
  }
}

const nextBin = resolve(ROOT, 'node_modules/.bin/next');
if (!existsSync(nextBin)) {
  console.error(`[dev] could not start next: ${nextBin} is missing (node scripts/ensure-worktree-deps.mjs .)`);
  process.exit(127);
}
// Restarted on the same port when it outgrows HELM_DEV_MAX_GB (default 5; 0 = off): scripts/lib/dev-memory-guard.mjs.
const server = runGuardedDev({ command: nextBin, args: [...nextArgs, ...args], cwd: ROOT, env: process.env });
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => server.stop(sig));
server.onExit((code, signal) => process.exit(code ?? (signal ? 1 : 0)));
