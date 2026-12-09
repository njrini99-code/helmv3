// A failed worktree create must not COST disk.
//
// 2026-08-29: scripts/new-worktree.sh started a multi-GiB `npm ci` with the
// volume already at 99%, died on ENOSPC partway through, and left an 858 MiB
// partial tree behind. The volume then reached zero bytes free, and at zero
// bytes nothing runs at all — the harness cannot write a command's output
// file, so no command could be issued to clean anything up. A tool that
// consumes space in order to fail is how a disk problem becomes a total stop.
//
// Two behaviours are pinned here. The precheck is tested for real, by running
// the script. The cleanup-on-ENOSPC branch is asserted at source level,
// because reproducing it honestly means filling the volume, which is the exact
// condition that made the machine unusable.

import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const REPO = resolve(__dirname, '../../..');
const SCRIPT = resolve(REPO, 'scripts/new-worktree.sh');

function run(task: string, env: Record<string, string>, extraArgs: string[] = []) {
  return spawnSync('bash', [SCRIPT, task, ...extraArgs], {
    cwd: REPO,
    encoding: 'utf-8',
    // The mutation budget is checked BEFORE the disk reserve, so it would
    // refuse first and these cases would never reach the gate they are about.
    // Raised here to isolate the disk gate — the budget has its own tests.
    env: { HELM_MAX_MUTATION_WORKTREES: '99', ...process.env, ...env },
  });
}

describe('new-worktree.sh refuses rather than half-creating', () => {
  it('refuses when free space is below the floor, and creates NOTHING', () => {
    const home = mkdtempSync(join(tmpdir(), 'helm-wt-precheck-'));
    const task = 'precheck-fixture-task';
    try {
      const r = run(task, { HELM_WORKTREE_HOME: home, HELM_MIN_FREE_GIB: '9999999' });

      expect(r.status, 'must exit non-zero so a caller cannot continue').toBe(1);
      expect(r.stderr).toMatch(/refusing: \d+ GiB free/);

      // The point of refusing early: nothing is left behind to reclaim later.
      expect(existsSync(join(home, task))).toBe(false);
      const branches = spawnSync('git', ['branch', '--list', `agent/${task}`], {
        cwd: REPO,
        encoding: 'utf-8',
      }).stdout;
      expect(branches.trim()).toBe('');
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  });

  it('tells a blocked caller how to reclaim, not just that it failed', () => {
    // At the moment this fires, the reader may have no working shell budget to
    // go looking. The way out belongs in the refusal.
    const home = mkdtempSync(join(tmpdir(), 'helm-wt-precheck-'));
    try {
      const r = run('precheck-fixture-task-2', {
        HELM_WORKTREE_HOME: home,
        HELM_MIN_FREE_GIB: '9999999',
      });
      // The reclaim path is now PARKING, which frees a checkout without
      // abandoning its branch — so a blocked caller is not forced to choose
      // between disk and unfinished work.
      expect(r.stderr).toContain('scripts/worktree-lifecycle.mjs --park');
      expect(r.stderr).toMatch(/HELM_DISK_RESERVE_GIB/);
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  });

  it('removes partial state when the install fails FOR SPACE (source-level)', () => {
    // Source-level on purpose — see the header. Both halves of the branch must
    // exist: a transient npm failure KEEPS the tree, an ENOSPC failure does not.
    //
    // This logic moved out of new-worktree.sh when installs became lazy. It now
    // lives with the install, which is the only thing that can exhaust a disk.
    const deps = readFileSync(resolve(REPO, 'scripts/ensure-worktree-deps.mjs'), 'utf-8');
    expect(deps).toMatch(/RESERVE_GIB/);
    expect(deps).toMatch(/rm.*node_modules|'-rf'/s);
    expect(deps).toContain('The worktree is intact');
  });
});

describe('--reattach is the inverse of --park', () => {
  // PARK removes a checkout and keeps the branch. Before --reattach there was
  // no supported way back: the door only ever ran `git worktree add -b`, and
  // the raw command that checks out an existing branch is refused by
  // guard-git. "The branch is kept" was true and unusable.

  it('refuses to reattach a branch that does not exist', () => {
    const home = mkdtempSync(join(tmpdir(), 'helm-wt-reattach-'));
    try {
      const r = run('reattach-no-such-branch', { HELM_WORKTREE_HOME: home }, ['--reattach']);
      expect(r.status).not.toBe(0);
      expect(r.stderr).toMatch(/--reattach needs branch .* to exist/);
      expect(existsSync(join(home, 'reattach-no-such-branch'))).toBe(false);
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  });

  it('refuses to CREATE over an existing branch, and names the way through', () => {
    // The old message said only that the branch existed, which left the
    // reader to guess whether their work was reachable at all.
    const src = readFileSync(resolve(REPO, 'scripts/lib/create-workspace.mjs'), 'utf-8');
    expect(src).toContain('pass --reattach to check it out here');
    expect(src).toContain('BRANCH_MISSING');
    expect(src).toContain('BRANCH_CHECKED_OUT');
  });

  it('reattaches by name only — never with a base that would move the branch', () => {
    const src = readFileSync(resolve(REPO, 'scripts/lib/create-workspace.mjs'), 'utf-8');
    // Creation passes --no-track and a base; reattachment passes neither.
    expect(src).toMatch(/reattach\s*\n?\s*\?\s*\[[^\]]*'worktree',\s*'add',\s*path,\s*branch\]/s);
    expect(src).toMatch(/'worktree',\s*'add',\s*'--no-track',\s*path,\s*'-b',\s*branch,\s*base/);
  });

  it('does not repeat the no-upstream warning for a branch that has one', () => {
    const src = readFileSync(resolve(REPO, 'scripts/lib/create-workspace.mjs'), 'utf-8');
    expect(src).toContain('(reattached, not created)');
    expect(src).toMatch(/upstream:/);
  });

  it('the shell door forwards the flag', () => {
    const sh = readFileSync(resolve(REPO, 'scripts/new-worktree.sh'), 'utf-8');
    expect(sh).toMatch(/--reattach\) REATTACH=1/);
    expect(sh).toMatch(/ARGS\+=\(--reattach\)/);
  });
});

describe('a new workspace defaults to parkable, --keep opts out', () => {
  // REVISED 2026-09-06 (worktree hygiene reset, PR #1863's aftermath): the
  // ownership problem this section used to solve — before a PR exists there
  // is no row to key intent on, and a five-minute-old worktree is clean,
  // pushed and lsof-silent, every signal the old rule read as "disposable" —
  // is now solved the other way. Every branch this door creates is
  // agent/<task>, so the door itself declares PARK_IF_REPRODUCIBLE by
  // default; `--keep` is the positive act that opts a worktree OUT, for the
  // rare case that should sit around. This does not reopen the #1681 shape:
  // classifyWorktree's dirty/live-process/OPEN-PR-owner-intent gates still
  // run before a PARK_IF_REPRODUCIBLE checkout is ever touched — parkPolicy
  // only says a checkout MAY be asked, never that removing it is safe.
  //
  // Asserted at the SOURCE because creating a real worktree here would spend
  // the mutation budget scripts/lib/create-workspace.mjs itself enforces
  // (default 3 — see docs/operations/WORKSPACES.md); scripts/__tests__/
  // create-workspace.test.ts covers the real-worktree case end to end.
  //
  // The marker is written by scripts/lib/create-workspace.mjs, not
  // scripts/new-worktree.sh directly — that file is now a thin CLI wrapper
  // that only parses flags and hands them to the shared module.
  const moduleSource = readFileSync(resolve(REPO, 'scripts/lib/create-workspace.mjs'), 'utf-8');

  /** The object literal that is actually written, not the prose around it. */
  const emitted = (() => {
    const open = moduleSource.indexOf('const marker = {', moduleSource.indexOf('.helm/workspace.json'));
    return moduleSource.slice(open, moduleSource.indexOf('};', open));
  })();

  it('scripts/lib/create-workspace.mjs writes parkPolicy from the keep flag, defaulting to PARK_IF_REPRODUCIBLE', () => {
    expect(emitted).toMatch(/parkPolicy:\s*keep \? 'KEEP' : 'PARK_IF_REPRODUCIBLE'/);
  });

  it('the CLI exposes --keep to force KEEP', () => {
    const cli = readFileSync(resolve(REPO, 'scripts/lib/create-workspace.mjs'), 'utf-8');
    expect(cli).toMatch(/--keep/);
    const shell = readFileSync(resolve(REPO, 'scripts/new-worktree.sh'), 'utf-8');
    expect(shell).toMatch(/--keep/);
  });

  it('the lifecycle tool refuses anything the marker has not released', () => {
    const lib = readFileSync(resolve(REPO, 'scripts/lib/worktree-lifecycle.mjs'), 'utf-8');
    // The gate must sit BEFORE the reproducibility checks, or a released-looking
    // checkout could be parked on pushed-ness alone — the #1681 shape.
    const gate = lib.indexOf('KEEP_WORKSPACE_INTENT_REQUIRED,\n      reason:');
    const upstream = lib.indexOf("verdict: UNKNOWN_REMOTE");
    expect(gate).toBeGreaterThan(0);
    expect(upstream).toBeGreaterThan(gate);
  });
});

describe('worktree retirement carries a standing grant', () => {
  it('the agent-layer doc records the standing grant for retiring worktrees', () => {
    // #1654 shipped retirement as report-only with owner approval required,
    // and nothing ever invoked it. The approval was a seventh check on top of
    // six the tool already performs, and it is the one that never fired in
    // time. Without this recorded, the next session asks again and the leak
    // resumes.
    const agents = readFileSync(resolve(REPO, 'docs/agents/README.md'), 'utf-8');
    expect(agents).toMatch(/STANDING OWNER[\s\S]{0,20}AUTHORIZATION/);
    // REVISED 2026-09-06: the two-command `gh pr merge && ... --retire` form
    // is now one command — see scripts/pr-land.mjs and docs/operations/CI_RUNBOOK.md.
    expect(agents).toContain('npm run pr:land -- <n>');
    expect(agents).toMatch(/runs `--retire`/i);
  });

  it('the tool itself says so, for a reader who never opens the agent-layer doc', () => {
    // retire-worktrees.sh is now a forwarding shim; the authority carries the
    // grant text, and the shim explains where it went.
    const cli = readFileSync(resolve(REPO, 'scripts/worktree-lifecycle.mjs'), 'utf-8');
    expect(cli).toMatch(/STANDING OWNER AUTHORIZATION/i);
    expect(cli).toMatch(/still needs a human/i);
    const shim = readFileSync(resolve(REPO, 'scripts/retire-worktrees.sh'), 'utf-8');
    expect(shim).toMatch(/worktree-lifecycle\.mjs/);
  });
});
