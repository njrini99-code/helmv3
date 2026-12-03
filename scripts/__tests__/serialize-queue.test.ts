// The queue cap in scripts/serialize.mjs: a gate that cannot get a slot within
// HELM_GATE_MAX_WAIT_MS exits 75 with a retry command instead of blocking or
// running anyway. Exercised against the real script and a throwaway lock dir.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

// @ts-expect-error -- plain .mjs module, scripts/ is outside tsconfig.
import { DEFAULT_MAX_WAIT_MS, parseWeight, pressureHolds, QUEUED_EXIT_CODE, queuedMessage } from '../serialize.mjs';

const SCRIPT = resolve(__dirname, '..', 'serialize.mjs');

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'helm-gates-'));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

/** A lock file naming a live pid (this test process), as a running gate would write. */
function holdSlot(name: string) {
  writeFileSync(join(dir, `${name}.lock`), `${process.pid}\nsome gate\n${process.cwd()}\n`);
}

function run(args: string[], env: Record<string, string> = {}) {
  return spawnSync(process.execPath, [SCRIPT, '--', ...args], {
    encoding: 'utf8',
    env: {
      PATH: process.env.PATH ?? '',
      HELM_GATE_DIR: dir,
      HELM_GATE_LEDGER: join(dir, 'ledger.jsonl'),
      HELM_GATE_POLL_MS: '20',
      // The real kernel level would make these tests depend on the laptop's memory at the time.
      HELM_GATE_FAKE_PRESSURE: '1',
      ...env,
    },
  });
}

describe('serialize queue cap', () => {
  it('defaults the wait cap to 8 minutes', () => {
    expect(DEFAULT_MAX_WAIT_MS).toBe(8 * 60 * 1000);
    expect(QUEUED_EXIT_CODE).toBe(75);
  });

  it('exits 75 with a retry command when every slot is held past the cap', () => {
    holdSlot('a');
    holdSlot('b');
    const r = run(['echo', 'hello world'], { HELM_GATE_SLOTS: '2', HELM_GATE_MAX_WAIT_MS: '150' });
    expect(r.status).toBe(75);
    expect(r.stdout).not.toContain('hello'); // the wrapped command never ran
    expect(r.stderr).toContain('queued');
    expect(r.stderr).toContain("retry with: echo 'hello world'");
  });

  it('runs the command and passes its exit code through when a slot is free', () => {
    holdSlot('a');
    const ok = run(['node', '-e', 'process.exit(0)'], { HELM_GATE_SLOTS: '2', HELM_GATE_MAX_WAIT_MS: '150' });
    expect(ok.status).toBe(0);
    const bad = run(['node', '-e', 'process.exit(3)'], { HELM_GATE_SLOTS: '2', HELM_GATE_MAX_WAIT_MS: '150' });
    expect(bad.status).toBe(3);
  });

  it('keeps a failing gate (its own code) distinguishable from being queued', () => {
    const r = run(['node', '-e', 'process.exit(1)'], { HELM_GATE_SLOTS: '2' });
    expect(r.status).toBe(1);
    expect(r.stderr).not.toContain('queued');
  });

  it('queuedMessage quotes arguments so the line can be pasted', () => {
    const m = queuedMessage({ holders: 2, slots: 2, waitedMs: 480000, command: ['npm', 'run', 'test:run', '--', '--shard=1/5', "it's"] });
    expect(m).toContain("retry with: npm run test:run -- --shard=1/5 'it'\\''s'");
    expect(m).toContain('8 min');
  });
});

describe('serialize weights, order, pressure and nesting', () => {
  const countLocks = `process.stdout.write(String(require('fs').readdirSync(process.env.HELM_GATE_DIR).filter((f) => f.endsWith('.lock')).length))`;

  it('reads the weight from --weight or HELM_GATE_WEIGHT, held to 1..slots', () => {
    expect(parseWeight([], undefined, 2)).toBe(1);
    expect(parseWeight(['--weight', '2'], undefined, 2)).toBe(2);
    expect(parseWeight(['--weight=2'], undefined, 2)).toBe(2);
    expect(parseWeight([], '2', 2)).toBe(2);
    expect(parseWeight(['--weight', '9'], undefined, 2)).toBe(2);
    expect(parseWeight(['--weight', '0'], undefined, 2)).toBe(1);
    expect(parseWeight(['--weight', 'lots'], undefined, 2)).toBe(1);
  });

  it('holds every gate at critical pressure and only heavy ones at a warning', () => {
    expect(pressureHolds(1, 2)).toBe(false);
    expect(pressureHolds(2, 1)).toBe(false);
    expect(pressureHolds(2, 2)).toBe(true);
    expect(pressureHolds(4, 1)).toBe(true);
  });

  it('a weight-2 gate holds two lock files while it runs, so an older copy of the script counts it right', () => {
    const r = run(['node', '-e', countLocks], { HELM_GATE_SLOTS: '2' });
    expect(r.status).toBe(0);
    expect(r.stdout).toBe('1');
    const heavy = spawnSync(process.execPath, [SCRIPT, '--weight', '2', '--', 'node', '-e', countLocks], {
      encoding: 'utf8',
      env: { PATH: process.env.PATH ?? '', HELM_GATE_DIR: dir, HELM_GATE_LEDGER: join(dir, 'ledger.jsonl'), HELM_GATE_POLL_MS: '20', HELM_GATE_FAKE_PRESSURE: '1', HELM_GATE_SLOTS: '2' },
    });
    expect(heavy.status).toBe(0);
    expect(heavy.stdout).toBe('2');
  });

  it('a weight-2 gate does not start beside a running gate', () => {
    holdSlot('a');
    const r = run(['echo', 'heavy'], { HELM_GATE_SLOTS: '2', HELM_GATE_WEIGHT: '2', HELM_GATE_MAX_WAIT_MS: '150' });
    expect(r.status).toBe(75);
    expect(r.stdout).not.toContain('heavy');
  });

  it('a gate does not pass an older live waiter, even when a slot is free', () => {
    writeFileSync(join(dir, `${process.pid}-1.wait`), `${process.pid}\nsome heavy gate\n${process.cwd()}\nweight=2\n`);
    const r = run(['echo', 'light'], { HELM_GATE_SLOTS: '2', HELM_GATE_MAX_WAIT_MS: '150' });
    expect(r.status).toBe(75);
    expect(r.stdout).not.toContain('light');
    expect(r.stderr).toContain('queued ahead');
  });

  it('at a memory warning, a light gate passes an older heavy waiter that the warning is holding back', () => {
    writeFileSync(join(dir, `${process.pid}-1.wait`), `${process.pid}\nsome heavy gate\n${process.cwd()}\nweight=2\n`);
    const r = run(['echo', 'light'], { HELM_GATE_SLOTS: '2', HELM_GATE_FAKE_PRESSURE: '2', HELM_GATE_MAX_WAIT_MS: '150' });
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('light');
    // An older light waiter is not held at a warning, so it still counts.
    writeFileSync(join(dir, `${process.pid}-2.wait`), `${process.pid}\nsome light gate\n${process.cwd()}\nweight=1\n`);
    const behind = run(['echo', 'second'], { HELM_GATE_SLOTS: '2', HELM_GATE_FAKE_PRESSURE: '2', HELM_GATE_MAX_WAIT_MS: '150' });
    expect(behind.status).toBe(75);
    expect(behind.stderr).toContain('queued ahead');
  });

  it('removes a waiter whose process is gone', () => {
    writeFileSync(join(dir, '99999999-1.wait'), '99999999\ngone\n');
    const r = run(['echo', 'ran'], { HELM_GATE_SLOTS: '2', HELM_GATE_MAX_WAIT_MS: '150' });
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('ran');
  });

  it('waits out critical pressure, and a warning only for a heavy gate', () => {
    const critical = run(['echo', 'x'], { HELM_GATE_FAKE_PRESSURE: '4', HELM_GATE_MAX_WAIT_MS: '150' });
    expect(critical.status).toBe(75);
    expect(critical.stderr).toContain('memory pressure is critical');
    expect(run(['echo', 'light'], { HELM_GATE_FAKE_PRESSURE: '2', HELM_GATE_MAX_WAIT_MS: '150' }).status).toBe(0);
    const heavy = run(['echo', 'heavy'], { HELM_GATE_FAKE_PRESSURE: '2', HELM_GATE_WEIGHT: '2', HELM_GATE_MAX_WAIT_MS: '150' });
    expect(heavy.status).toBe(75);
    expect(heavy.stderr).toContain('at a warning');
  });

  it('runs a gate started inside a held one at once, and tells the wrapped command it holds a slot', () => {
    holdSlot('a');
    holdSlot('b');
    const nested = run(['echo', 'nested'], { HELM_GATE_SLOTS: '2', HELM_GATE_HELD: '1', HELM_GATE_MAX_WAIT_MS: '150' });
    expect(nested.status).toBe(0);
    expect(nested.stdout).toContain('nested');
    rmSync(join(dir, 'a.lock'));
    rmSync(join(dir, 'b.lock'));
    const held = run(['node', '-e', 'process.stdout.write(process.env.HELM_GATE_HELD ?? "")'], { HELM_GATE_SLOTS: '2' });
    expect(held.stdout).toBe('1');
  });
});
