import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

// @ts-expect-error -- plain .mjs module, scripts/ is outside tsconfig.
import { canSkip, fingerprint } from '../typecheck-fast.mjs';

describe('typecheck:fast skip', () => {
  let dir: string;
  const git = (...a: string[]) => execFileSync('git', a, { cwd: dir, stdio: 'ignore' });

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'tc-fast-'));
    git('init', '-q');
    git('config', 'user.email', 't@example.com');
    git('config', 'user.name', 't');
    writeFileSync(join(dir, 'a.ts'), 'export const a = 1;\n');
    git('add', 'a.ts');
    git('commit', '-q', '-m', 'a');
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('is stable while nothing changes, and moves with tracked edits, untracked files, commits and arguments', () => {
    const clean = fingerprint(dir);
    expect(fingerprint(dir)).toBe(clean);

    writeFileSync(join(dir, 'a.ts'), 'export const a = 2;\n');
    const edited = fingerprint(dir);
    expect(edited).not.toBe(clean);
    writeFileSync(join(dir, 'a.ts'), 'export const a = 1;\n');
    expect(fingerprint(dir)).toBe(clean); // an edit undone is the same tree

    writeFileSync(join(dir, 'b.ts'), 'export const b = 1;\n');
    const untracked = fingerprint(dir);
    expect(untracked).not.toBe(clean);

    git('add', 'b.ts');
    git('commit', '-q', '-m', 'b');
    expect(fingerprint(dir)).not.toBe(untracked);
    expect(fingerprint(dir, ['--pretty'])).not.toBe(fingerprint(dir));
  });

  it('skips only on a matching stamp, never when forced', () => {
    expect(canSkip({ stamp: { fingerprint: 'x', ts: 1 }, fp: 'x', force: false })).toBe(true);
    expect(canSkip({ stamp: { fingerprint: 'x', ts: 1 }, fp: 'y', force: false })).toBe(false);
    expect(canSkip({ stamp: { fingerprint: 'x', ts: 1 }, fp: 'x', force: true })).toBe(false);
    expect(canSkip({ stamp: null, fp: 'x', force: false })).toBe(false);
  });
});
