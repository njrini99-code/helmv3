import { describe, it, expect } from 'vitest';
import { deadPermissionRules, inScope, unindexedServers, versionClaims } from '../check-tooling-drift.mjs';
import { toolsFromStream } from '../refresh-mcp-tool-snapshot.mjs';

const packages = { 'Chrome DevTools MCP': 'chrome-devtools-mcp', Next: 'next', 'Next.js': 'next', React: 'react' };
const installed = { 'chrome-devtools-mcp': '1.15.0', next: '16.5.1', react: '19.3.1' };
const claims = (line) => versionClaims(line, packages, (p) => installed[p]);

describe('versionClaims', () => {
  it('fails a doc that states an older version than package-lock.json', () => {
    expect(claims('Chrome DevTools MCP 1.12.0 is pinned')).toEqual([
      expect.objectContaining({ stated: '1.12.0', installed: '1.15.0', ok: false }),
    ]);
  });
  it('passes a claim that matches as far as it states', () => {
    expect(claims('Chrome DevTools MCP 1.15 and Next 16').map((c) => c.ok)).toEqual([true, true]);
  });
  it('reads a trailing + as a minimum', () => {
    expect(claims('needs React 19.2+ in dev builds')[0].ok).toBe(true);
    expect(claims('needs React 20+')[0].ok).toBe(false);
  });
  it('ignores "Next 7 days" and lines that carry an ISO date (history)', () => {
    expect(claims('the Next 7 days view')).toEqual([]);
    expect(claims('On 2026-11-13 Chrome DevTools MCP 1.12.0 reported 32 tools')).toEqual([]);
  });
});

describe('inScope', () => {
  const scope = { include: ['docs/**/*.md', 'AGENTS.md'], exclude: ['**/history/**', '**/*20[0-9][0-9]-[0-9][0-9]-[0-9][0-9]*'] };
  it('keeps current docs and drops history', () => {
    expect(inScope('docs/setup/TOOLS.md', scope)).toBe(true);
    expect(inScope('AGENTS.md', scope)).toBe(true);
    expect(inScope('docs/clubhouse/history/motion.md', scope)).toBe(false);
    expect(inScope('docs/plans/IOS_2026-08-25.md', scope)).toBe(false);
    expect(inScope('src/app/page.tsx', scope)).toBe(false);
  });
});

describe('unindexedServers', () => {
  it('fails a server in .mcp.json that the index never names', () => {
    const configs = [['.mcp.json', { mcpServers: { playwright: {}, 'playwright-test': {} } }]];
    expect(unindexedServers(configs, 'Browsers: `playwright` (Chromium).')).toEqual([{ file: '.mcp.json', name: 'playwright-test' }]);
    expect(unindexedServers(configs, '`playwright`, `playwright-test`')).toEqual([]);
  });
});

describe('deadPermissionRules', () => {
  const snapshot = { servers: { claude_ai_Vercel: ['create_deployment', 'request_promote'], playwright: ['browser_click'] } };
  const connectors = [
    { id: 'fba2ada3', display_name_prefix: 'mcp__claude_ai_Vercel__' },
    { id: 'eec160d1', display_name_prefix: null },
  ];
  const rule = (r, list = 'ask') => ({ list, rule: r });
  it('fails an ask rule for a tool the connector no longer has, under either spelling', () => {
    const dead = deadPermissionRules(
      [rule('mcp__claude_ai_Vercel__deploy_to_vercel'), rule('mcp__fba2ada3__deploy_to_vercel'), rule('mcp__claude_ai_Vercel__create_deployment')],
      snapshot,
      connectors,
    );
    expect(dead.map((d) => d.rule)).toEqual(['mcp__claude_ai_Vercel__deploy_to_vercel', 'mcp__fba2ada3__deploy_to_vercel']);
  });
  it('fails a whole-server rule for a server the session does not have', () => {
    expect(deadPermissionRules([rule('mcp__gone', 'allow'), rule('mcp__playwright', 'allow')], snapshot, connectors).map((d) => d.rule)).toEqual(['mcp__gone']);
  });
  it('ignores non-MCP rules', () => {
    expect(deadPermissionRules([rule('Bash(git status)', 'allow')], snapshot, connectors)).toEqual([]);
  });
});

describe('toolsFromStream', () => {
  it('groups MCP tools from the init event by server', () => {
    const stream = [
      '{"type":"system","subtype":"hook_started"}',
      '{"type":"system","subtype":"init","claude_code_version":"2.1.341","tools":["Bash","mcp__claude_ai_Vercel__list_teams","mcp__playwright-test__test_run","mcp__claude_ai_Vercel__create_deployment"]}',
    ].join('\n');
    expect(toolsFromStream(stream)).toEqual({
      version: '2.1.341',
      servers: { claude_ai_Vercel: ['list_teams', 'create_deployment'], 'playwright-test': ['test_run'] },
    });
  });
  it('returns null without an init event', () => {
    expect(toolsFromStream('{"type":"result"}')).toBeNull();
  });
});
