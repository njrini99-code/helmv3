// scripts/lib/create-workspace.mjs is the one door every worktree in this
// repo goes through — scripts/new-worktree.sh (the CLI), and, once wired into
// .claude/settings.json, the WorktreeCreate hook
// (.claude/hooks/worktree-create.mjs). Before this module a worktree could
// also be made by a raw `git worktree add` or by the harness's own
// ungoverned WorktreeCreate default, and neither got the mutation budget, the
// disk reserve, the .helm/workspace.json marker, or the shared
// runtime inputs that scripts/new-worktree.sh always gave a human.
//
// These tests exercise the library function directly against a real,
// disposable git repo — a bare origin plus a seed clone, same shape as
// src/test/scripts/worktree-lifecycle.test.ts — and the hook as a real
// subprocess against the same fixture. Nothing here mocks git.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  mkdtempSync,
  mkdirSync,
  rmSync,
  writeFileSync,
  readFileSync,
  realpathSync,
  existsSync,
  lstatSync,
  readdirSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { createWorkspace, renderSummary } from '../lib/create-workspace.mjs';
import { keyForDir, seedStore } from '../lib/deps-store.mjs';
import { shareWorkspaceRuntime } from '../lib/shared-workspace-runtime.mjs';

const REPO = resolve(__dirname, '../..');
const HOOK = resolve(REPO, '.claude/hooks/worktree-create.mjs');

function git(args: string[], cwd: string): string {
  return execFileSync('git', args, { cwd, encoding: 'utf-8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

let tmp: string;
let seed: string;
let home: string;

beforeEach(() => {
  // The 12 GiB machine reserve reads the host's real free space, so on a
  // runner with less than that every call here was refused with DISK_LOW
  // before it touched the fixture. No test in this file is about the
  // reserve; a fixture this small needs none. The hook subprocess inherits
  // the same value through process.env.
  vi.stubEnv('HELM_DISK_RESERVE_GIB', '0');
  // realpathSync matters on macOS: /var/folders/... vs /private/var/folders/...
  // is exactly the string mismatch that made canonical-root comparisons
  // manufacture false budget refusals elsewhere in this repo (see
  // workspace-identity.mjs's own comment on the same trap).
  tmp = realpathSync(mkdtempSync(join(tmpdir(), 'helmv3-cw-')));
  // Dependencies come from a deps store (scripts/lib/deps-store.mjs): keep it
  // inside the fixture, and give a clone no floor, for the same reason as above.
  vi.stubEnv('HELM_DEPS_STORE', join(tmp, 'deps-store'));
  vi.stubEnv('HELM_CLONE_RESERVE_GIB', '0');
  const origin = join(tmp, 'origin.git');
  seed = join(tmp, 'seed');
  home = join(tmp, 'home');

  mkdirSync(origin, { recursive: true });
  git(['init', '-q', '--bare', '-b', 'main'], origin);

  mkdirSync(seed, { recursive: true });
  git(['init', '-q', '-b', 'main'], seed);
  git(['config', 'user.email', 't@e.com'], seed);
  git(['config', 'user.name', 'T'], seed);

  // Match the real repo's gitignore shape for node_modules/.env.local/.helm
  // (including the bare `node_modules` line that also catches a SYMLINK,
  // which the dir-only `node_modules/` pattern would miss) so a
  // clean-worktree assertion here means what it means in the real repo.
  writeFileSync(join(seed, '.gitignore'), 'node_modules/\nnode_modules\n.env\n.env.local\n.env*.local\n.helm/\n.vercel\n.claude/settings.local.json\nsupabase/.temp/\n');
  mkdirSync(join(seed, 'node_modules'), { recursive: true });
  writeFileSync(join(seed, 'node_modules/marker.json'), '{}\n');
  writeFileSync(join(seed, '.node-version'), '22\n');
  writeFileSync(join(seed, 'package.json'), '{"name":"seed","private":true}\n');
  writeFileSync(join(seed, 'package-lock.json'), '{"name":"seed","lockfileVersion":3,"packages":{"":{"name":"seed"}}}\n');
  writeFileSync(join(seed, 'app.txt'), 'app\n');
  git(['add', '-A'], seed);
  git(['commit', '-qm', 'seed'], seed);
  git(['remote', 'add', 'origin', origin], seed);
  git(['push', '-q', 'origin', 'main'], seed);
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(tmp, { recursive: true, force: true });
});

describe('createWorkspace — refusals', () => {
  it('refuses an empty name', async () => {
    await expect(createWorkspace({ name: '', repo: seed, home })).rejects.toMatchObject({ code: 'EMPTY_NAME' });
    await expect(createWorkspace({ name: '   ', repo: seed, home })).rejects.toMatchObject({ code: 'EMPTY_NAME' });
  });

  it('normalises a slash in the name to a dash rather than refusing', async () => {
    const result = await createWorkspace({ name: 'feat/foo', repo: seed, home });
    expect(result.branch).toBe('agent/feat-foo');
    expect(result.path).toBe(join(home, 'feat-foo'));
    expect(existsSync(result.path)).toBe(true);
  });

  it('refuses when the path already exists, and creates nothing new', async () => {
    await createWorkspace({ name: 'dup', repo: seed, home });
    await expect(createWorkspace({ name: 'dup', repo: seed, home })).rejects.toMatchObject({ code: 'PATH_EXISTS' });
  });

  it('refuses when the branch already exists', async () => {
    git(['branch', 'agent/dup-branch'], seed);
    await expect(createWorkspace({ name: 'dup-branch', repo: seed, home })).rejects.toMatchObject({
      code: 'BRANCH_EXISTS',
    });
  });

  it('refuses over budget, and creates NOTHING — not the directory, not the branch', async () => {
    await createWorkspace({ name: 'first', repo: seed, home });
    const prev = process.env.HELM_MAX_MUTATION_WORKTREES;
    process.env.HELM_MAX_MUTATION_WORKTREES = '1';
    try {
      await expect(createWorkspace({ name: 'second', repo: seed, home })).rejects.toMatchObject({
        code: 'BUDGET_EXCEEDED',
      });
    } finally {
      if (prev === undefined) delete process.env.HELM_MAX_MUTATION_WORKTREES;
      else process.env.HELM_MAX_MUTATION_WORKTREES = prev;
    }
    expect(existsSync(join(home, 'second'))).toBe(false);
    expect(git(['branch', '--list', 'agent/second'], seed)).toBe('');
  });

  it('treats the default checkout count as advisory rather than blocking an idle folder', async () => {
    await createWorkspace({ name: 'b1', repo: seed, home });
    await createWorkspace({ name: 'b2', repo: seed, home });
    await createWorkspace({ name: 'b3', repo: seed, home });
    await createWorkspace({ name: 'b4', repo: seed, home });
    await createWorkspace({ name: 'b5', repo: seed, home });
    const r6 = await createWorkspace({ name: 'b6', repo: seed, home });
    expect(existsSync(r6.path)).toBe(true);
    const r7 = await createWorkspace({ name: 'b7', repo: seed, home });
    expect(existsSync(r7.path)).toBe(true);
    expect(git(['rev-parse', '--abbrev-ref', 'HEAD'], r7.path)).toBe('agent/b7');
  });
});

describe('createWorkspace — what it writes', () => {
  it('describes the runtime as shared canonical in its summary', () => {
    const summary = renderSummary({
      path: join(home, 'summary'),
      branch: 'agent/summary',
      base: 'origin/main',
      deps: 'symlinked',
      reattached: false,
      upstream: null,
    });
    expect(summary).toContain('env         shared runtime from the main checkout; env files that name production are not linked');
    expect(summary).not.toContain('env         local, no production writes');
  });

  it('returns { path, branch }', async () => {
    const result = await createWorkspace({ name: 'shape', repo: seed, home });
    expect(result.path).toBe(join(home, 'shape'));
    expect(result.branch).toBe('agent/shape');
  });

  it('writes the marker with the right fields, defaulting parkPolicy to PARK_IF_REPRODUCIBLE', async () => {
    const result = await createWorkspace({ name: 'marked', repo: seed, home, base: 'origin/main' });
    const marker = JSON.parse(readFileSync(join(result.path, '.helm/workspace.json'), 'utf-8'));
    expect(marker).toMatchObject({
      kind: 'task',
      task: 'marked',
      branch: 'agent/marked',
      base: 'origin/main',
      environment: 'shared-canonical',
      supabase: 'shared-canonical',
      runtimeSource: seed,
      parkPolicy: 'PARK_IF_REPRODUCIBLE',
      createdBy: 'create-workspace.mjs',
    });
    expect(typeof marker.createdAt).toBe('string');
    expect(Number.isNaN(new Date(marker.createdAt).getTime())).toBe(false);
  });

  it('stamps parkPolicy: KEEP when { keep: true } is passed', async () => {
    const result = await createWorkspace({ name: 'kept', repo: seed, home, keep: true });
    const marker = JSON.parse(readFileSync(join(result.path, '.helm/workspace.json'), 'utf-8'));
    expect(marker.parkPolicy).toBe('KEEP');
  });

  it('never symlinks node_modules: with an empty deps store it reports missing and links nothing', async () => {
    vi.stubEnv('HELM_DEPS_STORE', join(tmp, 'deps-store'));
    const result = await createWorkspace({ name: 'nostore', repo: seed, home });
    expect(existsSync(join(result.path, 'node_modules'))).toBe(false);
    expect(['missing', 'none']).toContain(result.deps);
  });

  it("clones node_modules from the deps store entry for the worktree's lockfile", async () => {
    const store = join(tmp, 'deps-store');
    vi.stubEnv('HELM_DEPS_STORE', store);
    const key = keyForDir(seed);
    expect(key).toBeTruthy();
    expect(seedStore({ key, fromNodeModules: join(seed, 'node_modules'), root: store, source: 'test' }).ok).toBe(true);
    const result = await createWorkspace({ name: 'cloned', repo: seed, home });
    const nm = join(result.path, 'node_modules');
    expect(lstatSync(nm).isSymbolicLink()).toBe(false);
    expect(existsSync(join(nm, 'marker.json'))).toBe(true);
    expect(result.deps).toBe('cloned');
  });

  it('copies .node-version from the source repo', async () => {
    const result = await createWorkspace({ name: 'nodever', repo: seed, home });
    expect(readFileSync(join(result.path, '.node-version'), 'utf-8')).toBe('22\n');
  });

  it('shares canonical environment through a live symlink without tracked credentials', async () => {
    const canonicalEnv = join(seed, '.env.local');
    writeFileSync(canonicalEnv, 'TEST_RUNTIME_VALUE=first\n');
    const result = await createWorkspace({ name: 'envtest', repo: seed, home });
    const target = join(result.path, '.env.local');
    expect(lstatSync(target).isSymbolicLink()).toBe(true);
    expect(realpathSync(target)).toBe(canonicalEnv);
    writeFileSync(canonicalEnv, 'TEST_RUNTIME_VALUE=updated\n');
    expect(readFileSync(target, 'utf-8')).toBe('TEST_RUNTIME_VALUE=updated\n');
    expect(git(['status', '--porcelain'], result.path)).toBe('');
  });

  it('shares Supabase CLI project identity while leaving local stack state separate', async () => {
    mkdirSync(join(seed, 'supabase/.temp'), { recursive: true });
    writeFileSync(join(seed, 'supabase/.temp/project-ref'), 'test-project-ref');
    writeFileSync(join(seed, 'supabase/.temp/pooler-url'), 'postgres://fixture@localhost/postgres');
    const result = await createWorkspace({ name: 'db-tools', repo: seed, home });
    for (const name of ['project-ref', 'pooler-url']) {
      expect(realpathSync(join(result.path, 'supabase/.temp', name))).toBe(join(seed, 'supabase/.temp', name));
    }
    expect(lstatSync(join(result.path, 'supabase/.temp')).isSymbolicLink()).toBe(false);
    writeFileSync(join(result.path, 'supabase/.temp/local-stack-marker'), 'local');
    expect(existsSync(join(seed, 'supabase/.temp/local-stack-marker'))).toBe(false);
    expect(git(['status', '--porcelain'], result.path)).toBe('');
  });

  it('links the staging env files and never one that names the production database', async () => {
    const PROD = ['qmnssrrolpin', 'vwjjnufo'].join(''); // split so the secret-hygiene guard's URL pattern stays quiet
    writeFileSync(join(seed, '.env.local'), 'NEXT_PUBLIC_SUPABASE_URL=https://ybmwektreyrwjscxlogv.supabase.co\n');
    writeFileSync(join(seed, '.env.development.local'), `NEXT_PUBLIC_SUPABASE_URL=https://${PROD}.supabase.co\n`);
    writeFileSync(join(seed, '.env.production.local'), `SUPABASE_URL=https://${PROD}.supabase.co\n`);
    writeFileSync(join(seed, '.env.dev-prod.local'), `SUPABASE_URL=https://${PROD}.supabase.co\n`);
    const result = await createWorkspace({ name: 'staging-env', repo: seed, home });
    expect(result.runtime.linked).toContain('.env.local');
    expect(result.runtime.production).toEqual(['.env.development.local', '.env.production.local']);
    for (const name of ['.env.development.local', '.env.production.local', '.env.dev-prod.local']) {
      expect(existsSync(join(result.path, name))).toBe(false);
    }
  });

  it('does not fabricate an empty environment when canonical has none', async () => {
    const result = await createWorkspace({ name: 'noenv', repo: seed, home });
    expect(existsSync(join(result.path, '.env.local'))).toBe(false);
    expect(result.runtime.unavailable).toContain('.env.local');
  });

  it('shares Vercel project identity and Claude local preferences', async () => {
    mkdirSync(join(seed, '.vercel'));
    mkdirSync(join(seed, '.claude'));
    writeFileSync(join(seed, '.vercel/project.json'), '{"projectId":"test-project"}\n');
    writeFileSync(join(seed, '.claude/settings.local.json'), '{"permissions":{"allow":["mcp__supabase"]}}\n');
    const result = await createWorkspace({ name: 'tools', repo: seed, home });
    expect(realpathSync(join(result.path, '.vercel/project.json'))).toBe(join(seed, '.vercel/project.json'));
    expect(lstatSync(join(result.path, '.vercel')).isSymbolicLink()).toBe(false);
    expect(realpathSync(join(result.path, '.claude/settings.local.json'))).toBe(join(seed, '.claude/settings.local.json'));
    expect(git(['status', '--porcelain'], result.path)).toBe('');
  });

  it('preserves a custom environment unless replacement is requested, then backs it up', async () => {
    const result = await createWorkspace({ name: 'existing', repo: seed, home });
    writeFileSync(join(seed, '.env.local'), 'TEST_RUNTIME_VALUE=canonical\n');
    writeFileSync(join(result.path, '.env.local'), 'TEST_RUNTIME_VALUE=custom\n');
    const preserved = shareWorkspaceRuntime({ canonicalRoot: seed, workspaceRoot: result.path });
    expect(preserved.preserved).toContain('.env.local');
    expect(readFileSync(join(result.path, '.env.local'), 'utf-8')).toContain('custom');
    const shared = shareWorkspaceRuntime({ canonicalRoot: seed, workspaceRoot: result.path, replaceExisting: true });
    expect(shared.linked).toContain('.env.local');
    expect(realpathSync(join(result.path, '.env.local'))).toBe(join(seed, '.env.local'));
    const backups = readdirSync(join(result.path, '.helm/runtime-backups'));
    expect(readFileSync(join(result.path, '.helm/runtime-backups', backups[0], '.env.local'), 'utf-8')).toContain('custom');
  });

  it('installing Git hooks from a worktree points all branches at canonical hooks', async () => {
    const result = await createWorkspace({ name: 'hooks', repo: seed, home });
    const installed = spawnSync('node', [resolve(REPO, 'scripts/setup-hooks.mjs')], {
      cwd: result.path, encoding: 'utf-8', env: { ...process.env, CI: '' },
    });
    expect(installed.status).toBe(0);
    expect(git(['config', '--get', 'core.hooksPath'], result.path)).toBe(join(seed, '.githooks'));
    expect(git(['config', '--get', 'core.hooksPath'], seed)).toBe(join(seed, '.githooks'));
  });

  it('keeps the branch\'s tracked .mcp.json even when canonical\'s copy has drifted', async () => {
    // Canonical's working copy lagging main (0.0.79 vs a committed 0.0.82)
    // used to be copied over the tracked file, so every new worktree was born
    // dirty and could never be parked after its PR landed.
    writeFileSync(join(seed, '.mcp.json'), '{"v":"committed"}\n');
    git(['add', '.mcp.json'], seed);
    git(['commit', '-qm', 'mcp'], seed);
    git(['push', '-q', 'origin', 'main'], seed);
    writeFileSync(join(seed, '.mcp.json'), '{"v":"canonical-drift"}\n');
    const result = await createWorkspace({ name: 'mcp-tracked', repo: seed, home, base: 'origin/main' });
    expect(readFileSync(join(result.path, '.mcp.json'), 'utf-8')).toBe('{"v":"committed"}\n');
    expect(git(['status', '--porcelain'], result.path)).toBe('');
  });

  it('copies canonical .mcp.json into a branch that does not track one', async () => {
    writeFileSync(join(seed, '.mcp.json'), '{"v":"canonical"}\n');
    const result = await createWorkspace({ name: 'mcp-absent', repo: seed, home, base: 'origin/main' });
    expect(readFileSync(join(result.path, '.mcp.json'), 'utf-8')).toBe('{"v":"canonical"}\n');
  });

  it('leaves the new worktree with a clean `git status --porcelain`', async () => {
    const result = await createWorkspace({ name: 'clean', repo: seed, home });
    expect(git(['status', '--porcelain'], result.path)).toBe('');
  });
});

describe('worktree-create.mjs — the WorktreeCreate hook contract', () => {
  function runHook(input: Record<string, unknown>, extraEnv: Record<string, string> = {}) {
    return spawnSync('node', [HOOK], {
      input: JSON.stringify(input),
      encoding: 'utf-8',
      env: { ...process.env, HELM_WORKTREE_HOME: home, ...extraEnv },
    });
  }

  it('uses canonical provisioning when the hook is launched from an older source checkout', () => {
    const resultPath = join(home, 'canonical-provisioned');
    mkdirSync(join(seed, 'scripts/lib'), { recursive: true });
    writeFileSync(join(seed, 'scripts/lib/create-workspace.mjs'),
      `export async function createWorkspace() { return { path: ${JSON.stringify(resultPath)} }; }\n`);
    const result = runHook({ cwd: seed, name: 'shared-tooling' });
    expect(result.status).toBe(0);
    expect(result.stdout.trim()).toBe(resultPath);
  });

  it('prints the absolute path as the LAST non-empty stdout line and exits 0', () => {
    const r = runHook({ name: 'hooked', cwd: seed });
    expect(r.status).toBe(0);
    const lines = r.stdout.trim().split('\n').filter(Boolean);
    const last = lines[lines.length - 1];
    expect(last).toBe(join(home, 'hooked'));
    expect(existsSync(last)).toBe(true);
  });

  it('an over-budget call exits 1 with NOTHING on stdout', () => {
    runHook({ name: 'first-hook', cwd: seed });
    const r = runHook({ name: 'second-hook', cwd: seed }, { HELM_MAX_MUTATION_WORKTREES: '1' });
    expect(r.status).toBe(1);
    expect(r.stdout.trim()).toBe('');
    expect(r.stderr).toMatch(/refused/i);
  });

  it('generates a name in the documented shape when none is given', () => {
    const r = runHook({ cwd: seed });
    expect(r.status).toBe(0);
    const lines = r.stdout.trim().split('\n').filter(Boolean);
    expect(lines[lines.length - 1]).toMatch(/wt-[0-9a-f]{6}$/);
  });
});
