// The dev memory guard restarts `next dev` when it outgrows HELM_DEV_MAX_GB. These pin how it reads memory (compressed
// pages included), when it is allowed to restart, and that a restart brings a new server up while stop() ends it.
import { describe, it, expect } from 'vitest';
import {
  DEFAULT_LIMIT_GB,
  descendants,
  limitMBFromEnv,
  parseTopMem,
  runGuardedDev,
  shouldRestart,
  sumTopMem,
} from '../dev-memory-guard.mjs';

describe('limitMBFromEnv', () => {
  it('defaults to 5 GB, reads a number, and treats 0 or off as disabled', () => {
    expect(limitMBFromEnv({})).toBe(DEFAULT_LIMIT_GB * 1024);
    expect(limitMBFromEnv({ HELM_DEV_MAX_GB: '8' })).toBe(8192);
    expect(limitMBFromEnv({ HELM_DEV_MAX_GB: '2.5' })).toBe(2560);
    expect(limitMBFromEnv({ HELM_DEV_MAX_GB: '0' })).toBe(0);
    expect(limitMBFromEnv({ HELM_DEV_MAX_GB: 'off' })).toBe(0);
    expect(limitMBFromEnv({ HELM_DEV_MAX_GB: 'lots' })).toBe(DEFAULT_LIMIT_GB * 1024);
  });
});

describe('reading top', () => {
  it('parses MEM sizes in every unit top prints', () => {
    expect(parseTopMem('11G')).toBe(11264);
    expect(parseTopMem('9421M')).toBe(9421);
    expect(parseTopMem('512K')).toBe(0.5);
    expect(parseTopMem('3584K+')).toBe(3.5);
    expect(parseTopMem('n/a')).toBeNull();
  });

  it('sums the MEM column under the header and ignores the summary lines above it', () => {
    const top = [
      'Processes: 612 total',
      'PhysMem: 15G used (2700M wired, 5600M compressor), 300M unused.',
      '',
      'PID    MEM',
      '76589  9421M',
      '76590  1G',
      '',
    ].join('\n');
    expect(sumTopMem(top)).toBe(9421 + 1024);
    expect(sumTopMem('no header here')).toBeNull();
  });

  it('walks the whole process tree below the server', () => {
    const ps = ['1 0', '100 1', '101 100', '102 101', '200 1', '103 100'].join('\n');
    expect(descendants(ps, 100).sort()).toEqual([100, 101, 102, 103]);
    expect(descendants(ps, 999)).toEqual([999]);
  });
});

describe('shouldRestart', () => {
  const base = { limitMB: 5120, quietMs: 10_000, minUpMs: 60_000 };
  it('restarts only past the limit, when quiet, after the server has been up a minute', () => {
    expect(shouldRestart({ ...base, footprintMB: 9000, quietForMs: 12_000, upMs: 120_000 })).toBe(true);
    expect(shouldRestart({ ...base, footprintMB: 4000, quietForMs: 12_000, upMs: 120_000 })).toBe(false);
    expect(shouldRestart({ ...base, footprintMB: 9000, quietForMs: 2_000, upMs: 120_000 })).toBe(false);
    expect(shouldRestart({ ...base, footprintMB: 9000, quietForMs: 12_000, upMs: 30_000 })).toBe(false);
    expect(shouldRestart({ ...base, limitMB: 0, footprintMB: 99_999, quietForMs: 99_999, upMs: 999_999 })).toBe(false);
    expect(shouldRestart({ ...base, footprintMB: null, quietForMs: 12_000, upMs: 120_000 })).toBe(false);
  });
});

describe('runGuardedDev', () => {
  it('restarts an oversized server with a new process, then stop() ends it for good', async () => {
    const logs = [];
    const server = runGuardedDev({
      command: process.execPath,
      args: ['-e', 'setInterval(() => {}, 1000)'],
      env: { ...process.env, NO_COLOR: '1' },
      echo: false,
      limitMB: 100,
      quietMs: 0,
      minUpMs: 0,
      intervalMs: 50,
      measure: () => 9000,
      log: (line) => logs.push(line),
    });
    const first = server.pid;
    const deadline = Date.now() + 5000;
    while (server.pid === first && Date.now() < deadline) await new Promise((r) => setTimeout(r, 25));
    expect(server.pid).not.toBe(first);
    expect(logs[0]).toMatch(/restarting next dev: 8\.8 GB is over the 0\.1 GB limit/);
    const exited = new Promise((resolve) => server.onExit(resolve));
    server.stop();
    await exited;
    expect(() => process.kill(server.pid, 0)).toThrow();
  });

  it('never restarts when the limit is off', async () => {
    const logs = [];
    let measured = 0;
    const server = runGuardedDev({
      command: process.execPath,
      args: ['-e', 'setInterval(() => {}, 1000)'],
      echo: false,
      limitMB: 0,
      intervalMs: 20,
      measure: () => ((measured += 1), 9000),
      log: (line) => logs.push(line),
    });
    const first = server.pid;
    await new Promise((r) => setTimeout(r, 200));
    expect(server.pid).toBe(first);
    expect(measured).toBe(0);
    expect(logs).toEqual([]);
    const exited = new Promise((resolve) => server.onExit(resolve));
    server.stop();
    await exited;
  });
});
