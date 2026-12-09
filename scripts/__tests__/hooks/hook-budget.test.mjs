// Every Claude Code hook in .claude/settings.json runs inside a session's wait.
// This keeps that wait bounded and visible: each command hook must declare a
// timeout, and the hooks a session waits on at start, on each prompt and before
// compaction must exit 0 well inside it on a plain input. Worktree hooks are
// left out on purpose: they create and remove real checkouts.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const ROOT = process.cwd();
const settings = JSON.parse(readFileSync(resolve(ROOT, '.claude/settings.json'), 'utf-8'));
const entries = Object.entries(settings.hooks ?? {}).flatMap(([event, groups]) =>
  groups.flatMap((g) => (g.hooks ?? []).map((h) => ({ event, matcher: g.matcher, ...h }))),
);
const RUNNABLE = new Set(['SessionStart', 'UserPromptSubmit', 'PreCompact']);

describe('hook time budget', () => {
  it('every command hook declares a timeout', () => {
    const missing = entries.filter((h) => h.type === 'command' && !(h.timeout > 0));
    expect(missing.map((h) => `${h.event}: ${h.command}`)).toEqual([]);
  });

  for (const h of entries.filter((e) => e.type === 'command' && RUNNABLE.has(e.event))) {
    it(`${h.event}${h.matcher ? ` (${h.matcher})` : ''} exits 0 within half its timeout: ${h.command.slice(0, 70)}`, () => {
      const input = JSON.stringify({
        session_id: 'hook-budget-test',
        source: 'startup',
        trigger: 'manual',
        hook_event_name: h.event,
        prompt: 'hello',
        cwd: ROOT,
      });
      const started = Date.now();
      const run = spawnSync('bash', ['-c', h.command], {
        input,
        cwd: ROOT,
        encoding: 'utf-8',
        timeout: h.timeout * 1000,
        // Offline: the release check reads production over the network.
        env: { ...process.env, CLAUDE_PROJECT_DIR: ROOT, HELM_SESSION_OFFLINE: '1' },
      });
      const elapsed = Date.now() - started;
      expect(run.status, run.stderr).toBe(0);
      expect(elapsed).toBeLessThan((h.timeout * 1000) / 2);
    }, 120_000);
  }
});
