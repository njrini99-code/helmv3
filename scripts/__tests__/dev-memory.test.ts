import { describe, expect, it } from 'vitest';

// @ts-expect-error -- plain .mjs module, scripts/ is outside tsconfig.
import { devBundlerArgs, nextDevPids, otherServersWarning } from '../lib/dev-memory.mjs';

describe('dev-memory', () => {
  it('runs Turbopack unless the caller named a bundler', () => {
    expect(devBundlerArgs([])).toEqual(['--turbopack']);
    expect(devBundlerArgs(['-p', '3100'])).toEqual(['--turbopack']);
    expect(devBundlerArgs(['--webpack'])).toEqual([]);
    expect(devBundlerArgs(['--turbopack'])).toEqual([]);
  });

  it('finds next dev command lines, not its own process or the launcher', () => {
    const ps = [
      '  101  01:00:00 node /Users/x/worktrees/helmv3/a/node_modules/.bin/next dev --webpack -p 3042',
      '  102     02:10 node /Users/x/worktrees/helmv3/b/node_modules/.bin/next dev --webpack --hostname 127.0.0.1 --port 3100',
      '  103     02:09 next-server (v16.4.6)',
      '  104     05:00 node scripts/dev.mjs',
      '  105     05:00 node /Users/x/node_modules/.bin/next build --webpack',
      '  200     00:05 node /Users/x/node_modules/.bin/next dev',
    ].join('\n');
    expect(nextDevPids(ps, 200)).toEqual([101, 102]);
  });

  it('says nothing when no other server runs, and names each one when some do', () => {
    expect(otherServersWarning([])).toBeNull();
    const w = otherServersWarning([{ pid: 101, cwd: '/Users/x/worktrees/helmv3/a' }, { pid: 102, cwd: null }]);
    expect(w).toContain('2 other next dev server(s)');
    expect(w).toContain('pid 101  /Users/x/worktrees/helmv3/a');
    expect(w).toContain('kill <pid>');
  });
});
