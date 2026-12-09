#!/usr/bin/env node
/**
 * Stop `next dev` servers that have been idle for more than 2 hours, and stray
 * test, type-check and browser processes whose parent is gone.
 *
 *   npm run dev:stop-idle                   list them, stop nothing
 *   npm run dev:stop-idle -- --apply        send SIGTERM to each idle server and stray
 *   npm run dev:stop-idle -- --idle-hours 6 a different threshold
 *
 * A stray is a vitest, tsgo/tsc, Playwright or Playwright-browser process
 * whose parent died (it now belongs to launchd, ppid 1) and that has run for
 * more than 30 minutes: nothing will ever read its output. `npm run dev` stops
 * servers idle for an hour itself before it starts (scripts/dev.mjs).
 *
 * Why: every worktree that ran `npm run dev` and was forgotten keeps a ~1 GB
 * Node process and its file watchers for days. On the owner's Mac a launch agent
 * (com.helm.dev-stop-idle, docs/operations/GATES.md) runs it with --apply every
 * hour since 2026-12-03, after forgotten servers and orphaned checks pushed the
 * 16 GB machine into watchdog kills; elsewhere, run it when the machine feels slow.
 *
 * "Idle" is measured by the checkout's own dev output, not by CPU: the newest
 * modification time under <cwd>/.next/ (the trace file and the server output
 * Next rewrites whenever a page compiles or a request is traced). A server that
 * started less than the threshold ago is never idle, whatever its files say,
 * and a process whose working directory cannot be read is left alone.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { cliGuard } from './lib/cli-guard.mjs';

/** "[[dd-]hh:]mm:ss" from `ps -o etime` to milliseconds. Pure. */
export function parseEtime(etime) {
  const m = /^(?:(\d+)-)?(?:(\d+):)?(\d+):(\d+)$/.exec(String(etime).trim());
  if (!m) return null;
  const [, d = '0', h = '0', mi, s] = m;
  return (((Number(d) * 24 + Number(h)) * 60 + Number(mi)) * 60 + Number(s)) * 1000;
}

/** `ps -axo pid=,etime=,command=` lines to rows. Pure. */
export function parsePs(output) {
  const rows = [];
  for (const line of String(output).split('\n')) {
    const m = /^\s*(\d+)\s+(\S+)\s+(.*)$/.exec(line);
    if (!m) continue;
    const ageMs = parseEtime(m[2]);
    if (ageMs !== null) rows.push({ pid: Number(m[1]), ageMs, command: m[3] });
  }
  return rows;
}

/** A `next dev` server (the CLI, the node entry point, or its next-server child). Pure. */
export function isNextDev(command) {
  return /(^|[\s/])next(-server)?(\s|$)/.test(command) && /(\bdev\b|next-server)/.test(command) && !/dev-stop-idle/.test(command);
}

/** Pure decision. `lastActiveMs` is the newest .next mtime, or null when unknown. */
export function isIdle({ ageMs, lastActiveMs, now, thresholdMs }) {
  if (ageMs < thresholdMs) return false; // too young to have idled that long
  if (lastActiveMs === null) return false; // cannot tell: leave it alone
  return now - lastActiveMs > thresholdMs;
}

/** Newest mtime under `dir`, to a small depth so the walk stays cheap. */
export function newestMtime(dir, depth = 3) {
  let newest = null;
  const visit = (path, left) => {
    let entries;
    try {
      entries = readdirSync(path, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const full = join(path, e.name);
      try {
        const t = statSync(full).mtimeMs;
        if (newest === null || t > newest) newest = t;
        if (e.isDirectory() && left > 0 && e.name !== 'cache') visit(full, left - 1);
      } catch {
        /* vanished mid-walk */
      }
    }
  };
  visit(dir, depth);
  return newest;
}

export function cwdOf(pid) {
  try {
    const out = execFileSync('lsof', ['-a', '-p', String(pid), '-d', 'cwd', '-Fn'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    const line = out.split('\n').find((l) => l.startsWith('n'));
    return line ? line.slice(1) : null;
  } catch {
    return null;
  }
}

/**
 * The next dev servers in `ps -axo pid=,etime=,command=` output (the CLI and its next-server child each get a row),
 * with their checkout, last activity and idle verdict. `cwdOf` and `lastActiveOf` are injected so the test needs no
 * processes; `exclude` holds pids that are never listed (the caller and its parent).
 */
export function devServers({ psOutput, now, thresholdMs, exclude = [], cwdOf: cwdFn = cwdOf, lastActiveOf }) {
  return parsePs(psOutput)
    .filter((r) => isNextDev(r.command) && !exclude.includes(r.pid))
    .map((r) => {
      const cwd = cwdFn(r.pid);
      const lastActiveMs = cwd ? lastActiveOf(cwd) : null;
      return { ...r, cwd, lastActiveMs, cli: !/next-server/.test(r.command), idle: isIdle({ ageMs: r.ageMs, lastActiveMs, now, thresholdMs }) };
    });
}

/** The servers on this machine right now (see devServers). */
export function liveDevServers({ thresholdMs, exclude = [process.pid, process.ppid] }) {
  const psOutput = execFileSync('ps', ['-axo', 'pid=,etime=,command='], { encoding: 'utf8' });
  const lastActiveOf = (cwd) => (existsSync(join(cwd, '.next')) ? newestMtime(join(cwd, '.next')) : null);
  return devServers({ psOutput, now: Date.now(), thresholdMs, exclude, lastActiveOf });
}

/** `ps -axo pid=,ppid=,etime=,command=` lines to rows. Pure. */
export function parsePsParents(output) {
  const rows = [];
  for (const line of String(output).split('\n')) {
    const m = /^\s*(\d+)\s+(\d+)\s+(\S+)\s+(.*)$/.exec(line);
    if (!m) continue;
    const ageMs = parseEtime(m[3]);
    if (ageMs !== null) rows.push({ pid: Number(m[1]), ppid: Number(m[2]), ageMs, command: m[4] });
  }
  return rows;
}

const STRAY = /node_modules\/\.bin\/vitest|vitest\/dist\/|[/\s]tsgo(\s|$)|typescript\/bin\/tsc|\/bin\/tsc6?(\s|$)|ms-playwright\/|playwright\/lib\/|@playwright\/test|node_modules\/\.bin\/playwright test/;

/** A check, test or browser process orphaned to launchd for longer than `minAgeMs`. Never the user's own Chrome. Pure. */
export function isStray({ ppid, ageMs, command }, minAgeMs = 30 * 60 * 1000) {
  return ppid === 1 && ageMs > minAgeMs && STRAY.test(command) && !/Google Chrome\.app/.test(command);
}

function stop(pid, apply) {
  if (!apply) return;
  try {
    process.kill(pid, 'SIGTERM');
    console.log(`        stopped pid ${pid}`);
  } catch (e) {
    console.log(`        could not stop pid ${pid}: ${e.message}`);
  }
}

function main() {
  const cli = cliGuard({
    name: 'scripts/dev-stop-idle.mjs',
    summary: 'Lists `next dev` servers idle for more than 2 hours, and test, type-check and browser processes orphaned for more than 30 minutes; with --apply, stops them with SIGTERM. Idle means nothing under the checkout\'s .next directory changed for that long.',
    usage: '[--idle-hours N]',
    options: [['--idle-hours N', 'Idle threshold in hours (default 2)']],
  });
  const hoursArg = process.argv.indexOf('--idle-hours');
  const hours = hoursArg === -1 ? 2 : Number(process.argv[hoursArg + 1]);
  if (!Number.isFinite(hours) || hours <= 0) {
    console.error('--idle-hours needs a positive number.');
    process.exit(2);
  }
  const now = Date.now();
  const servers = liveDevServers({ thresholdMs: hours * 3600 * 1000 });
  let found = 0;
  if (servers.length === 0) console.log('No next dev servers running.');
  for (const s of servers) {
    const quiet = s.lastActiveMs === null ? 'unknown' : `${Math.round((now - s.lastActiveMs) / 360000) / 10}h quiet`;
    console.log(`${s.idle ? 'IDLE  ' : 'active'}  pid ${s.pid}  up ${Math.round(s.ageMs / 360000) / 10}h  ${quiet}  ${s.cwd ?? '(cwd unreadable)'}`);
    if (!s.idle) continue;
    found += 1;
    stop(s.pid, cli.apply);
  }
  const ps = execFileSync('ps', ['-axo', 'pid=,ppid=,etime=,command='], { encoding: 'utf8' });
  for (const r of parsePsParents(ps).filter((row) => isStray(row) && row.pid !== process.pid)) {
    console.log(`STRAY   pid ${r.pid}  up ${Math.round(r.ageMs / 360000) / 10}h  parent gone  ${r.command.slice(0, 120)}`);
    found += 1;
    stop(r.pid, cli.apply);
  }
  if (!cli.apply && found > 0) console.log(`[dry-run] would stop ${found} process(es). Re-run with --apply to do it.`);
  if (found === 0) console.log('Nothing idle or stray.');
}

if (process.argv[1] && import.meta.url === `file://${process.argv[1]}`) main();
