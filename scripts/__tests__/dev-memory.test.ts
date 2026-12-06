import { describe, expect, it } from 'vitest';

// @ts-expect-error -- plain .mjs module, scripts/ is outside tsconfig.
import { devBundlerArgs, devMaxOthers, otherServersWarning, planDevStart, pressureRefuses } from '../lib/dev-memory.mjs';
// @ts-expect-error -- plain .mjs module.
import { devServers, isStray, parsePsParents } from '../dev-stop-idle.mjs';
// @ts-expect-error -- plain .mjs module.
import { localServerRefusal } from '../lib/local-browser-guard.mjs';

const HOUR = 3600 * 1000;

describe('dev-memory', () => {
  it('runs Turbopack unless the caller named a bundler', () => {
    expect(devBundlerArgs([])).toEqual(['--turbopack']);
    expect(devBundlerArgs(['-p', '3100'])).toEqual(['--turbopack']);
    expect(devBundlerArgs(['--webpack'])).toEqual([]);
    expect(devBundlerArgs(['--turbopack'])).toEqual([]);
  });

  it('lists dev servers with their checkout and idle verdict, never the excluded pids', () => {
    const now = 10 * HOUR;
    const ps = [
      '  101  03:00:00 node /w/a/node_modules/.bin/next dev --webpack -p 3042',
      '  102  03:00:00 next-server (v16.4.6)',
      '  103     02:10 node /w/b/node_modules/.bin/next dev --webpack --hostname 127.0.0.1 --port 3100',
      '  104     05:00 node scripts/dev.mjs',
      '  105     05:00 node /w/c/node_modules/.bin/next build --webpack',
      '  200     00:05 node /w/d/node_modules/.bin/next dev',
    ].join('\n');
    const cwd: Record<number, string> = { 101: '/w/a', 102: '/w/a', 103: '/w/b', 200: '/w/d' };
    const active: Record<string, number> = { '/w/a': now - 2 * HOUR, '/w/b': now - 60_000, '/w/d': now };
    const rows = devServers({
      psOutput: ps,
      now,
      thresholdMs: HOUR,
      exclude: [200],
      cwdOf: (pid: number) => cwd[pid] ?? null,
      lastActiveOf: (dir: string) => active[dir] ?? null,
    });
    expect(rows.map((r: { pid: number; cli: boolean; idle: boolean }) => [r.pid, r.cli, r.idle])).toEqual([
      [101, true, true],
      [102, false, true],
      [103, true, false],
    ]);
  });

  it('stops idle servers, counts busy ones by their CLI, and refuses a third', () => {
    const idleA = { pid: 101, cli: true, idle: true, cwd: '/w/a' };
    const idleChild = { pid: 102, cli: false, idle: true, cwd: '/w/a' };
    const busyB = { pid: 103, cli: true, idle: false, cwd: '/w/b' };
    const busyBChild = { pid: 104, cli: false, idle: false, cwd: '/w/b' };
    const busyC = { pid: 105, cli: true, idle: false, cwd: '/w/c' };
    expect(planDevStart([idleA, idleChild, busyB, busyBChild])).toEqual({ stop: [101, 102], busy: [{ pid: 103, cwd: '/w/b' }], refuse: false });
    expect(planDevStart([busyB, busyBChild, busyC]).refuse).toBe(true);
    expect(planDevStart([busyB, busyC], { force: true }).refuse).toBe(false);
    expect(planDevStart([])).toEqual({ stop: [], busy: [], refuse: false });
  });

  it('allows one dev server at a time on a 16 GB machine and two others beside it on a bigger one', () => {
    const GB = 1024 ** 3;
    expect(devMaxOthers(16 * GB)).toBe(1);
    expect(devMaxOthers(8 * GB)).toBe(1);
    expect(devMaxOthers(32 * GB)).toBe(2);
    expect(devMaxOthers(Number.NaN)).toBe(2);
    expect(devMaxOthers(0)).toBe(2);
    const busyB = { pid: 103, cli: true, idle: false, cwd: '/w/b' };
    expect(planDevStart([busyB], { maxOthers: devMaxOthers(16 * GB) }).refuse).toBe(true);
    expect(planDevStart([busyB], { maxOthers: devMaxOthers(32 * GB) }).refuse).toBe(false);
    expect(planDevStart([busyB], { maxOthers: 1, force: true }).refuse).toBe(false);
  });

  it('refuses a new dev server only under critical memory pressure, unless forced', () => {
    expect(pressureRefuses(1)).toBe(false);
    expect(pressureRefuses(2)).toBe(false);
    expect(pressureRefuses(4)).toBe(true);
    expect(pressureRefuses(4, { force: true })).toBe(false);
  });

  it('says nothing when no other server runs, names each one when some do, and says why it refuses', () => {
    expect(otherServersWarning([])).toBeNull();
    const w = otherServersWarning([{ pid: 101, cwd: '/w/a' }, { pid: 102, cwd: null }]);
    expect(w).toContain('2 other next dev server(s)');
    expect(w).toContain('pid 101  /w/a');
    expect(w).toContain('kill <pid>');
    expect(otherServersWarning([{ pid: 101, cwd: '/w/a' }], { refuse: true })).toContain('HELM_DEV_FORCE=1');
    expect(otherServersWarning([{ pid: 101, cwd: '/w/a' }], { refuse: true })).toContain('does not start beside it');
  });
});

describe('stray processes', () => {
  const rows = parsePsParents(
    [
      '  301     1  01:10:00 node /w/a/node_modules/.bin/vitest run --project unit',
      '  302     1  01:10:00 node /w/a/node_modules/vitest/dist/workers/forks.js',
      '  303     1  02:00:00 /w/a/node_modules/@typescript/native-preview-darwin-arm64/lib/tsgo --noEmit -p tsconfig.json',
      '  304     1  02:00:00 /Users/x/Library/Caches/ms-playwright/webkit-2200/pw_run.sh --inspector-pipe',
      '  305     1  05:00:00 /Applications/Google Chrome.app/Contents/Frameworks/Helpers/chrome_crashpad_handler',
      '  306   900  02:00:00 node /w/a/node_modules/.bin/vitest run',
      '  307     1     10:00 node /w/a/node_modules/.bin/vitest run',
      '  308     1  09:00:00 node /w/a/node_modules/.bin/next dev',
    ].join('\n'),
  );

  it('reads pid, parent, age and command', () => {
    expect(rows[0]).toEqual({ pid: 301, ppid: 1, ageMs: 70 * 60 * 1000, command: 'node /w/a/node_modules/.bin/vitest run --project unit' });
  });

  it('flags only orphaned checks, tests and Playwright browsers older than 30 minutes', () => {
    expect(rows.filter((r: { pid: number }) => isStray(r)).map((r: { pid: number }) => r.pid)).toEqual([301, 302, 303, 304]);
  });
});

describe('local browser suites', () => {
  it('refuse to start their own server locally, unless CI or asked for', () => {
    expect(localServerRefusal({ what: 'Suite', env: {} })).toContain('gh workflow run clubhouse-quality.yml');
    expect(localServerRefusal({ what: 'Suite', env: { CI: 'true' } })).toBeNull();
    expect(localServerRefusal({ what: 'Suite', env: { HELM_LOCAL_BROWSER_SUITE: '1' } })).toBeNull();
  });
});
