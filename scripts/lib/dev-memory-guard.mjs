// Keeps a `next dev` server from taking the whole machine.
//
// Webpack's dev server keeps every route it has compiled in memory and never gives it back, so a session that walks
// many routes (a screen sweep, an audit walkthrough) grows it without limit: 9.4 GB in 13 minutes and 12 GB soon after
// on 2026-12-01, most of it compressed, until macOS memory pressure went critical on a 16 GB Mac. This runs the server
// and, when the footprint of its whole process tree passes the limit and nothing has compiled or been requested for a
// few seconds, restarts it on the same port. The restart costs one recompile of the next route opened.
//
//   HELM_DEV_MAX_GB=5   the default limit
//   HELM_DEV_MAX_GB=8   a higher one
//   HELM_DEV_MAX_GB=0   off
//
// Footprint is what macOS counts against memory: top's MEM, compressed pages included (ps's RSS leaves those out, and
// that is how a 12 GB server looked like 2 GB). On Linux: VmRSS + VmSwap.
import { execFileSync, spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';

export const DEFAULT_LIMIT_GB = 5;

/** The limit in MB from HELM_DEV_MAX_GB; 0 means off. Pure. */
export function limitMBFromEnv(env = process.env) {
  const raw = env.HELM_DEV_MAX_GB;
  if (raw === undefined || raw === '') return DEFAULT_LIMIT_GB * 1024;
  if (/^(0|off|false|no)$/i.test(raw.trim())) return 0;
  const gb = Number(raw);
  return Number.isFinite(gb) && gb > 0 ? Math.round(gb * 1024) : DEFAULT_LIMIT_GB * 1024;
}

/** A size from `top -stats mem` ("11G", "9421M", "512K", "1024B", "3584K+") in MB, or null. Pure. */
export function parseTopMem(text) {
  const m = /^(\d+(?:\.\d+)?)([BKMGT])?[+-]?$/.exec(String(text).trim());
  if (!m) return null;
  const n = Number(m[1]);
  const per = { B: 1 / 1048576, K: 1 / 1024, M: 1, G: 1024, T: 1048576 }[m[2] ?? 'B'];
  return n * per;
}

/** `root` and every pid below it, from `ps -axo pid=,ppid=` text. Pure. */
export function descendants(psText, root) {
  const children = new Map();
  for (const line of String(psText).split('\n')) {
    const [pid, ppid] = line.trim().split(/\s+/).map(Number);
    if (!pid || Number.isNaN(ppid)) continue;
    if (!children.has(ppid)) children.set(ppid, []);
    children.get(ppid).push(pid);
  }
  const out = [];
  const queue = [root];
  while (queue.length) {
    const pid = queue.shift();
    if (out.includes(pid)) continue;
    out.push(pid);
    queue.push(...(children.get(pid) ?? []));
  }
  return out;
}

/** Sum of the MEM column of `top -l 1 -stats pid,mem` output. Pure. */
export function sumTopMem(topText) {
  let seenHeader = false;
  let total = 0;
  for (const line of String(topText).split('\n')) {
    const cols = line.trim().split(/\s+/);
    if (cols[0] === 'PID') {
      seenHeader = true;
      continue;
    }
    if (!seenHeader || cols.length < 2) continue;
    const mb = parseTopMem(cols[1]);
    if (mb !== null) total += mb;
  }
  return seenHeader ? total : null;
}

/** Footprint in MB of `root`'s process tree, or null when it cannot be read. */
export function treeFootprintMB(root) {
  const pids = descendants(execFileSync('ps', ['-axo', 'pid=,ppid='], { encoding: 'utf8' }), root);
  if (process.platform === 'darwin') {
    const args = ['-l', '1', '-stats', 'pid,mem', ...pids.flatMap((p) => ['-pid', String(p)])];
    return sumTopMem(execFileSync('top', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
  }
  let kb = 0;
  for (const pid of pids) {
    try {
      const status = readFileSync(`/proc/${pid}/status`, 'utf8');
      for (const key of ['VmRSS', 'VmSwap']) kb += Number(new RegExp(`^${key}:\\s+(\\d+)`, 'm').exec(status)?.[1] ?? 0);
    } catch {
      // the process ended between ps and here
    }
  }
  return kb / 1024;
}

/** Restart only past the limit, after the server has been up a while, and when nothing is compiling or loading. Pure. */
export function shouldRestart({ footprintMB, limitMB, quietForMs, quietMs, upMs, minUpMs }) {
  if (!limitMB || footprintMB === null || footprintMB === undefined) return false;
  return footprintMB > limitMB && quietForMs >= quietMs && upMs >= minUpMs;
}

/**
 * Runs `command args` (a `next dev`) and restarts it when it outgrows the limit. Its stdout is read to know when the
 * server is busy (Next logs each compile and request) and echoed unless `echo` is false; stderr passes through.
 * Returns { pid, stop(signal), onExit(cb) }; onExit fires once, when the server stops for good.
 */
export function runGuardedDev({
  command,
  args,
  cwd,
  env = process.env,
  echo = true,
  limitMB = limitMBFromEnv(env),
  quietMs = 10_000,
  minUpMs = 60_000,
  intervalMs = 15_000,
  measure = treeFootprintMB,
  log = (line) => console.error(line),
}) {
  const childEnv = echo && process.stdout.isTTY && !env.NO_COLOR ? { ...env, FORCE_COLOR: env.FORCE_COLOR ?? '1' } : env;
  const listeners = [];
  let child;
  let startedAt = 0;
  let lastActivity = 0;
  let restarting = false;
  let stopping = false;
  let timer = null;

  // Its own process group, so a restart or stop takes next's workers with it.
  const killTree = (proc, signal) => {
    try {
      process.kill(-proc.pid, signal);
    } catch {
      proc.kill(signal);
    }
  };

  const start = () => {
    const proc = spawn(command, args, { cwd, env: childEnv, detached: true, stdio: ['ignore', 'pipe', 'inherit'] });
    child = proc;
    startedAt = lastActivity = Date.now();
    proc.stdout.on('data', (chunk) => {
      lastActivity = Date.now();
      if (echo) process.stdout.write(chunk);
    });
    proc.on('exit', (code, signal) => {
      if (restarting && !stopping) {
        restarting = false;
        start();
        return;
      }
      if (timer) clearInterval(timer);
      for (const cb of listeners.splice(0)) cb(code, signal);
    });
  };

  start();

  if (limitMB > 0) {
    timer = setInterval(() => {
      if (restarting || stopping || child.exitCode !== null) return;
      let mb;
      try {
        mb = measure(child.pid);
      } catch {
        return;
      }
      const now = Date.now();
      if (!shouldRestart({ footprintMB: mb, limitMB, quietForMs: now - lastActivity, quietMs, upMs: now - startedAt, minUpMs })) return;
      log(
        `[dev] restarting next dev: ${(mb / 1024).toFixed(1)} GB is over the ${(limitMB / 1024).toFixed(1)} GB limit ` +
          '(webpack dev keeps every compiled route; HELM_DEV_MAX_GB=0 turns this off)',
      );
      restarting = true;
      const old = child;
      killTree(old, 'SIGTERM');
      setTimeout(() => old.exitCode === null && old.signalCode === null && killTree(old, 'SIGKILL'), 10_000).unref();
    }, intervalMs);
  }

  return {
    get pid() {
      return child.pid;
    },
    get exitCode() {
      return child.exitCode;
    },
    stop(signal = 'SIGTERM') {
      stopping = true;
      if (timer) clearInterval(timer);
      if (child.exitCode === null && child.signalCode === null) killTree(child, signal);
    },
    onExit(cb) {
      listeners.push(cb);
    },
  };
}
