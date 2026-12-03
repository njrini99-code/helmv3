#!/usr/bin/env node
// Checks the Claude Code setup on this Mac and prints the exact fix for each problem
// (docs/setup/CLAUDE_TOOLS_MAP.md explains the causes). Read-only: it never changes anything.
//
//   node scripts/claude-setup-check.mjs              this checkout, fast checks
//   node scripts/claude-setup-check.mjs --full       every worktree, plus `claude mcp list` and worktree hygiene
//   node scripts/claude-setup-check.mjs --session    SessionStart hook mode: reads the hook's JSON on stdin, stays
//                                                    silent when clean or outside helmv3, always exits 0
//   --out <file>     also write the report to <file>; {date} becomes today's YYYY-MM-DD
//   --notify         post a macOS notification when there are problems (the weekly job uses this)
//
// Exit code: 0 when clean, 1 when there are problems (except --session, which is always 0).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { defaultContext, formatFindings, fullChecks, helmCheckoutRoot, sessionChecks } from './lib/claude-setup-check.mjs';

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const value = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

if (flag('--help') || flag('-h')) {
  console.log(readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 13).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
  process.exit(0);
}

if (flag('--session')) {
  try {
    let cwd = process.cwd();
    try {
      cwd = JSON.parse(readFileSync(0, 'utf8') || '{}').cwd || cwd;
    } catch {
      // no stdin: use the process cwd
    }
    const root = helmCheckoutRoot(cwd);
    if (!root) process.exit(0);
    const findings = sessionChecks(defaultContext(root));
    if (findings.length) {
      const text = `${formatFindings(findings, 'Claude setup check')}\n(Fix these before relying on the affected tools; details: docs/setup/CLAUDE_TOOLS_MAP.md.)`;
      process.stdout.write(`${JSON.stringify({ hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: text } })}\n`);
    }
  } catch {
    // never break a session
  }
  process.exit(0);
}

const root = helmCheckoutRoot(process.cwd()) ?? process.cwd();
const ctx = defaultContext(root);
const findings = flag('--full') ? fullChecks(ctx) : sessionChecks(ctx);
const report = `${formatFindings(findings, `Claude setup check (${flag('--full') ? 'all worktrees' : root})`)}\n`;
process.stdout.write(report);

const out = value('--out')?.replace('{date}', new Date().toLocaleDateString('en-CA'));
if (out) {
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `# Claude setup check, ${new Date().toISOString()}\n\n${report}`);
}
if (flag('--notify') && findings.length) {
  const where = out ? ` Report: ${out}` : '';
  try {
    execFileSync('osascript', ['-e', `display notification "${findings.length} problem(s) in the Claude setup.${where.replace(/"/g, '')}" with title "Helm: Claude setup check"`]);
  } catch {
    // notifications are best effort
  }
}
process.exit(findings.length ? 1 : 0);
