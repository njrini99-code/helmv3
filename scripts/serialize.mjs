#!/usr/bin/env node
// scripts/serialize.mjs — machine-wide scheduler for the heavy gates.
//
// Usage:  node scripts/serialize.mjs [--weight N] -- <command> [args...]
//
// Every worktree on this machine shares one lock directory (~/.helm-gates by
// default). The machine has HELM_GATE_SLOTS (default 2) slots; a gate takes
// `--weight` of them (default 1, at most all of them) and waits until that many
// are free. The wrapped command's exit code is passed through untouched, so a
// gate can never read as green because of the wrapper.
//
// Why this exists (measured 2026-09-05 on the owner's 16 GB laptop): one
// `tsc --noEmit` loads ~8,700 files and costs ~2.85 GB; vitest forks up to ten
// workers per run; `next build` spawns up to nine. Five agent worktrees running
// gates at once put the machine at 3.8 GB of a 4 GB swap and a load average of
// 26. Nothing was slow; everything was running at the same time.
//
// WEIGHTS (2026-12-03). Two tsgo runs together took the laptop to critical
// memory pressure (one tsgo peaks at 2 to 7.5 GB), so a type-check or a build
// takes both slots (`--weight 2` in package.json): one of them at a time, and
// nothing else beside it. A light gate (a vitest run of a few files) takes one.
// A weight-N gate writes N lock files, so a checkout still on the older copy of
// this script, which counts lock files, sees the gate's real size.
//
// FIRST COME, FIRST SERVED. A waiting gate leaves a `.wait` file. A gate starts
// only when it fits AND no older live waiter is ahead of it, so a heavy gate is
// not starved by light ones that keep arriving and fit in a gap. A waiter that
// memory pressure is holding back (below) does not count as ahead: at a warning
// a queued type-check waits, and test runs behind it still start.
//
// MEMORY PRESSURE (macOS). A gate does not start while the kernel reports
// critical memory pressure, and a heavy gate (weight 2 or more) does not start
// while it reports a warning either; the wait counts toward the cap below.
// HELM_GATE_PRESSURE=0 turns this off.
//
// NESTING. The wrapped command runs with HELM_GATE_HELD=1, and a gate started
// under it runs at once without queueing: a held slot never waits behind itself.
//
// Locks name a pid. A lock (or a waiter) whose pid is gone is removed on the
// next scan, so a crashed gate never blocks anyone. Set HELM_GATE_NOWAIT=1 to
// bypass the queue for a one-off, or HELM_GATE_SLOTS=<n> on a bigger box.
//
// QUEUE CAP (2026-10-07). A gate waits at most HELM_GATE_MAX_WAIT_MS (default
// 8 minutes). Past that it does NOT run anyway, as it used to after 20 minutes:
// it exits 75 (EX_TEMPFAIL) at once with "queued, retry with: <cmd>". A caller
// that blocks for 20 minutes behind two other gates has nothing to show for it,
// and an agent shell cannot tell a hung gate from a queued one. Exit 75 is
// distinct from a gate that ran and failed, so a wrapper can retry only that.

import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir, platform } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SLOTS = Math.max(1, Number(process.env.HELM_GATE_SLOTS ?? 2));
const DIR = process.env.HELM_GATE_DIR ?? join(homedir(), '.helm-gates');
export const DEFAULT_MAX_WAIT_MS = 8 * 60 * 1000;
/** Exit status for "no slot within the wait cap" (sysexits EX_TEMPFAIL). */
export const QUEUED_EXIT_CODE = 75;
const MAX_WAIT_MS = Number(process.env.HELM_GATE_MAX_WAIT_MS ?? DEFAULT_MAX_WAIT_MS);
const POLL_MS = Math.max(10, Number(process.env.HELM_GATE_POLL_MS ?? 2000));

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = join(__dirname, '..');
// Gate timings are local runtime telemetry. Keeping them under `.helm/` makes
// the report available in every checkout without turning each passed gate into
// a tracked working-tree change that blocks worktree retirement.
const LEDGER_PATH = process.env.HELM_GATE_LEDGER ?? join(REPO_ROOT, '.helm', 'runtime', 'gates.jsonl');
const LEDGER_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

// This file is both the CLI entry point and (for `recordGateTiming`) an
// importable module for its unit test — guard the argv parsing and the
// process.exit()-ing paths so `import { recordGateTiming } from
// './serialize.mjs'` never triggers them.
const isMain = process.argv[1] && import.meta.url === `file://${process.argv[1]}`;

/**
 * The gate's weight from the arguments before `--` (`--weight N` or `--weight=N`) or HELM_GATE_WEIGHT: a whole number
 * from 1 to `slots`. A weight larger than the machine would never start, so it is held to `slots`.
 */
export function parseWeight(optionArgs, envValue, slots) {
  let raw = envValue;
  for (let i = 0; i < optionArgs.length; i += 1) {
    const a = optionArgs[i];
    if (a === '--weight') raw = optionArgs[i + 1];
    else if (a.startsWith('--weight=')) raw = a.slice('--weight='.length);
  }
  const n = Math.floor(Number(raw ?? 1));
  return Math.min(Math.max(1, Number.isFinite(n) ? n : 1), slots);
}

/**
 * Whether memory pressure holds a gate back: critical (4) holds every gate, a warning (2) holds a heavy one (weight 2
 * or more). 1 is normal. Pure, for the test.
 */
export function pressureHolds(level, weight) {
  if (level >= 4) return true;
  return level >= 2 && weight >= 2;
}

/** The kernel's memory pressure level (1 normal, 2 warning, 4 critical); 1 off macOS, when turned off, or unreadable. */
function readPressure() {
  if (process.env.HELM_GATE_FAKE_PRESSURE) return Number(process.env.HELM_GATE_FAKE_PRESSURE) || 1;
  if (process.env.HELM_GATE_PRESSURE === '0' || platform() !== 'darwin') return 1;
  const r = spawnSync('sysctl', ['-n', 'kern.memorystatus_vm_pressure_level'], { encoding: 'utf8' });
  return Number(String(r.stdout ?? '').trim()) || 1;
}

const sep = process.argv.indexOf('--');
const cmd = process.argv.slice(sep >= 0 ? sep + 1 : 2);
const WEIGHT = parseWeight(sep >= 0 ? process.argv.slice(2, sep) : [], process.env.HELM_GATE_WEIGHT, SLOTS);
if (isMain && cmd.length === 0) {
  console.error('usage: node scripts/serialize.mjs [--weight N] -- <command> [args...]');
  process.exit(2);
}

// The npm lifecycle name (e.g. "typecheck", "test", "build") is a stable,
// short gate identifier when this runs via `npm run <script>`; fall back to
// the wrapped command line for a direct invocation.
const GATE_NAME = process.env.npm_lifecycle_event || cmd.join(' ');

/** Quote one argument for a copy-pasteable shell command. */
function shellQuote(arg) {
  return /^[A-Za-z0-9_@%+=:,./-]+$/.test(arg) ? arg : `'${arg.replace(/'/g, `'\\''`)}'`;
}

/** The message printed when the queue cap is hit. Pure, so the wording is testable. */
export function queuedMessage({ holders: n, slots, waitedMs, command }) {
  const minutes = Math.round(waitedMs / 6000) / 10;
  return (
    `[serialize] queued: ${n} heavy gate(s) held all ${slots} slot(s) for ${minutes} min, so this gate did not start.\n` +
    `[serialize] retry with: ${command.map(shellQuote).join(' ')}\n` +
    `[serialize] (HELM_GATE_NOWAIT=1 skips the queue for a one-off; HELM_GATE_MAX_WAIT_MS changes the cap.)`
  );
}

/**
 * Append one timing row to the ledger and trim rows older than 30 days.
 * Exported for the unit test; never throws — a ledger write failure must
 * never turn a passing gate into a failing one.
 */
export function recordGateTiming({ ts, gate, waitMs, runMs, slots, weight, ledgerPath = LEDGER_PATH }) {
  try {
    mkdirSync(dirname(ledgerPath), { recursive: true });
    const cutoff = ts - LEDGER_RETENTION_MS;
    let kept = [];
    try {
      kept = readFileSync(ledgerPath, 'utf8')
        .split('\n')
        .filter(Boolean)
        .map((line) => {
          try {
            return JSON.parse(line);
          } catch {
            return null;
          }
        })
        .filter((row) => row && typeof row.ts === 'number' && row.ts >= cutoff);
    } catch {
      /* no ledger yet */
    }
    kept.push(weight === undefined ? { ts, gate, waitMs, runMs, slots } : { ts, gate, waitMs, runMs, slots, weight });
    writeFileSync(ledgerPath, kept.map((row) => JSON.stringify(row)).join('\n') + '\n');
  } catch (e) {
    console.error(`[serialize] could not write gate timing ledger: ${e.message}`);
  }
}

function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e && e.code === 'EPERM';
  }
}

/** The live files of one kind in the lock directory; a file whose pid is gone is removed. */
function scan(ext) {
  mkdirSync(DIR, { recursive: true });
  const out = [];
  for (const f of readdirSync(DIR)) {
    if (!f.endsWith(ext)) continue;
    const file = join(DIR, f);
    let pid = NaN;
    let text = '';
    try {
      text = readFileSync(file, 'utf8');
      pid = Number(text.split('\n')[0]);
    } catch {
      /* unreadable: treat as stale */
    }
    if (!Number.isInteger(pid) || !alive(pid)) {
      try {
        unlinkSync(file);
      } catch {
        /* already gone */
      }
      continue;
    }
    let mtime;
    try {
      mtime = statSync(file).mtimeMs;
    } catch {
      continue; // removed between the listing and now
    }
    out.push({ file, name: f, pid, mtime, text });
  }
  return out;
}

/** Held lock files, oldest first. Each counts as one slot: a weight-N gate holds N of them. */
const holders = () => scan('.lock').sort((a, b) => a.mtime - b.mtime || a.name.localeCompare(b.name));
/** Gates waiting for a slot, oldest first (the start time is in the name, `<pid>-<startedMs>.wait`; the weight in the file). */
const waiters = () =>
  scan('.wait')
    .map((w) => ({
      ...w,
      started: Number(w.name.split('-')[1]?.replace('.wait', '')) || w.mtime,
      weight: Number(/^weight=(\d+)$/m.exec(w.text)?.[1]) || 1,
    }))
    .sort((a, b) => a.started - b.started || a.name.localeCompare(b.name));

function removeAll(files) {
  for (const f of files) {
    try {
      unlinkSync(f);
    } catch {
      /* already gone */
    }
  }
}

async function acquire() {
  const started = Date.now();
  const stamp = `${process.pid}-${started}`;
  const waitFile = join(DIR, `${stamp}.wait`);
  mkdirSync(DIR, { recursive: true });
  writeFileSync(waitFile, `${process.pid}\n${cmd.join(' ')}\n${process.cwd()}\nweight=${WEIGHT}\n`);
  process.on('exit', () => removeAll([waitFile]));
  let said = '';
  const say = (why) => {
    if (why !== said) console.error(`[serialize] ${why}`);
    said = why;
  };
  for (;;) {
    const running = holders();
    const level = readPressure();
    // Older waiters, except those memory pressure is holding back: they could not start now anyway.
    const ahead = waiters().filter(
      (w) => w.file !== waitFile && (w.started < started || (w.started === started && w.pid < process.pid)) && !pressureHolds(level, w.weight),
    );
    if (pressureHolds(level, WEIGHT)) {
      say(`memory pressure is ${level === 4 ? 'critical' : 'at a warning'}; this ${WEIGHT >= 2 ? 'heavy ' : ''}gate waits for it to ease…`);
    } else if (ahead.length > 0) {
      say(`${ahead.length} gate(s) queued ahead of this one; waiting for them to start…`);
    } else if (running.length + WEIGHT <= SLOTS) {
      const mine = Array.from({ length: WEIGHT }, (_, i) => join(DIR, `${stamp}-${i}.lock`));
      for (const f of mine) writeFileSync(f, `${process.pid}\n${cmd.join(' ')}\n${process.cwd()}\nweight=${WEIGHT}\n`);
      // Two gates can pass the check together: each keeps its locks only if every one of them is among the first SLOTS.
      const all = holders();
      if (mine.every((f) => {
        const idx = all.findIndex((x) => x.file === f);
        return idx >= 0 && idx < SLOTS;
      })) {
        removeAll([waitFile]);
        process.on('exit', () => removeAll(mine));
        return Date.now() - started;
      }
      removeAll(mine);
    } else {
      say(`${running.length} of ${SLOTS} slot(s) in use on this machine; this gate needs ${WEIGHT}, waiting…`);
    }
    if (Date.now() - started > MAX_WAIT_MS) {
      removeAll([waitFile]);
      console.error(queuedMessage({ holders: running.length, slots: SLOTS, waitedMs: Date.now() - started, command: cmd }));
      process.exit(QUEUED_EXIT_CODE);
    }
    await new Promise((r) => setTimeout(r, POLL_MS));
  }
}

function run(waitMs) {
  const runStarted = Date.now();
  // HELM_GATE_HELD: a gate the command starts runs inside this one's slot instead of queueing behind it.
  const child = spawn(cmd[0], cmd.slice(1), { stdio: 'inherit', env: { ...process.env, HELM_GATE_HELD: '1' } });
  for (const sig of ['SIGINT', 'SIGTERM']) {
    process.on(sig, () => child.kill(sig));
  }
  child.on('error', (e) => {
    console.error(`[serialize] could not start ${cmd[0]}: ${e.message}`);
    process.exit(127);
  });
  child.on('exit', (code, signal) => {
    recordGateTiming({
      ts: runStarted,
      gate: GATE_NAME,
      waitMs,
      runMs: Date.now() - runStarted,
      slots: SLOTS,
      weight: WEIGHT,
    });
    process.exit(code ?? (signal ? 1 : 0));
  });
}

if (isMain) {
  if (process.env.HELM_GATE_NOWAIT === '1' || process.env.HELM_GATE_HELD === '1') {
    run(0);
  } else {
    acquire().then(run);
  }
}
