// Fixture tests for .claude/hooks/no-prod-in-audit.mjs (PreToolUse, matcher mcp__.*|Bash|WebFetch): during an audit the one
// Supabase tool answers only for staging (project_id) and no MCP call names production. Each case feeds the hook the
// PreToolUse JSON Claude Code sends, the way the session runs it.
import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { decide, serverOf, supabaseConnectorIds, PROD_REF } from '../../../.claude/hooks/no-prod-in-audit.mjs';

const HOOK = resolve(process.cwd(), '.claude/hooks/no-prod-in-audit.mjs');
const STAGING_REF = 'ybmwektreyrwjscxlogv';

function run(tool_name, tool_input, { audit = true } = {}) {
  const env = { ...process.env };
  delete env.HELM_AUDIT;
  if (audit) env.HELM_AUDIT = '1';
  const out = execFileSync('node', [HOOK], {
    input: JSON.stringify({ hook_event_name: 'PreToolUse', tool_name, tool_input }),
    env,
    encoding: 'utf-8',
  });
  return out.trim() ? JSON.parse(out).hookSpecificOutput : null;
}

describe('during an audit (HELM_AUDIT=1)', () => {
  it('lets the connector run `select 1` against staging', () => {
    expect(run('mcp__claude_ai_Supabase__execute_sql', { project_id: STAGING_REF, query: 'select 1' })).toBeNull();
    expect(run('mcp__claude_ai_Supabase__search_docs', { graphql_query: '{ searchDocs(query: "rls") { nodes { title } } }' })).toBeNull();
  });

  it('denies a staging call that names production', () => {
    const out = run('mcp__claude_ai_Supabase__execute_sql', { project_id: STAGING_REF, query: `select '${PROD_REF}'` });
    expect(out.permissionDecision).toBe('deny');
    expect(out.permissionDecisionReason).toMatch(/production/);
  });

  it('denies a Supabase call with no project or another project, under every server name', () => {
    const [id] = supabaseConnectorIds();
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    for (const server of [id, 'claude_ai_Supabase', 'supabase', 'plugin_supabase_supabase']) {
      expect(run(`mcp__${server}__execute_sql`, { query: 'select 1' }).permissionDecision).toBe('deny');
      expect(run(`mcp__${server}__list_tables`, { project_id: 'someotherproject000' }).permissionDecision).toBe('deny');
    }
  });

  it('denies a browser opening the production site, and lets it open a preview', () => {
    expect(run('mcp__playwright-webkit__browser_navigate', { url: 'https://helmsportslabs.com/golf/dashboard' }).permissionDecision).toBe('deny');
    expect(run('mcp__safari-native__navigate_to_url', { url: 'https://www.helmsportslabs.com' }).permissionDecision).toBe('deny');
    expect(run('mcp__playwright-webkit__browser_navigate', { url: 'https://helmv3-abc123-nick-rinis-projects.vercel.app/golf/dashboard' })).toBeNull();
  });

  // The 15 Nov 2026 audit got each of these past the hook: a bare host, a protocol-relative URL, WebFetch and Bash.
  it('denies the production site written without a scheme, or protocol-relative', () => {
    expect(run('mcp__playwright-webkit__browser_navigate', { url: 'helmsportslabs.com/golf/login' }).permissionDecision).toBe('deny');
    expect(run('mcp__playwright-webkit__browser_navigate', { url: 'www.helmsportslabs.com' }).permissionDecision).toBe('deny');
    expect(run('mcp__chrome-devtools__navigate_page', { url: '//helmsportslabs.com/golf/dashboard' }).permissionDecision).toBe('deny');
  });

  it('denies WebFetch and Bash when they name the production site or project', () => {
    expect(run('WebFetch', { url: 'https://helmsportslabs.com/golf/login', prompt: 'read it' }).permissionDecision).toBe('deny');
    expect(run('Bash', { command: 'curl -s https://www.helmsportslabs.com/golf/dashboard' }).permissionDecision).toBe('deny');
    expect(run('Bash', { command: `npx supabase db dump --project-ref ${PROD_REF}` }).permissionDecision).toBe('deny');
  });

  it('lets Bash and WebFetch run when they name no production target', () => {
    expect(run('Bash', { command: 'npm run release:status' })).toBeNull();
    expect(run('WebFetch', { url: 'https://helmv3-abc123-nick-rinis-projects.vercel.app/golf/login', prompt: 'read it' })).toBeNull();
    // A look-alike domain is not production.
    expect(run('WebFetch', { url: 'https://nothelmsportslabs.com', prompt: 'read it' })).toBeNull();
  });

  it('leaves a demo email address that mentions the domain alone', () => {
    expect(run('mcp__playwright-webkit__browser_type', { text: 'demo.coach@helmsportslabs.com' })).toBeNull();
  });

  it('refuses a call it cannot read', () => {
    const out = execFileSync('node', [HOOK], { input: 'not json', env: { ...process.env, HELM_AUDIT: '1' }, encoding: 'utf-8' });
    expect(JSON.parse(out).hookSpecificOutput.permissionDecision).toBe('deny');
  });
});

describe('Sentry and Vercel during an audit: reads only', () => {
  it('lets Sentry real-user speed data and issue reads through, by name and by connector id', () => {
    expect(run('mcp__claude_ai_Sentry__search_traces', { query: 'transaction:/golf/dashboard' })).toBeNull();
    expect(run('mcp__claude_ai_Sentry__get_issue_details', { issueId: 'HELM-1' })).toBeNull();
    expect(run('mcp__7524981b-0003-40de-9f86-c5275420784a__find_organizations', {})).toBeNull();
    expect(run('mcp__claude_ai_Vercel__get_runtime_logs', { projectId: 'prj_x' })).toBeNull();
  });
  it('denies a Sentry or Vercel write, under either spelling', () => {
    for (const tool of [
      'mcp__claude_ai_Sentry__update_issue',
      'mcp__claude_ai_Sentry__create_alert_rule',
      'mcp__claude_ai_Vercel__create_deployment',
      'mcp__claude_ai_Vercel__put_firewall_config',
      'mcp__fba2ada3-c190-4053-b91a-3e81f5296483__pause_project',
    ]) {
      expect(run(tool, {})?.permissionDecision, tool).toBe('deny');
    }
  });
  it('leaves Sentry and Vercel writes alone outside an audit', () => {
    expect(run('mcp__claude_ai_Sentry__update_issue', {}, { audit: false })).toBeNull();
  });
});

describe('outside an audit', () => {
  it('leaves Bash and WebFetch alone, production included', () => {
    expect(run('Bash', { command: 'curl -s https://helmsportslabs.com/golf/login' }, { audit: false })).toBeNull();
    expect(run('WebFetch', { url: 'https://helmsportslabs.com', prompt: 'read it' }, { audit: false })).toBeNull();
  });

  it('allows everything, production included', () => {
    expect(run('mcp__claude_ai_Supabase__execute_sql', { project_id: PROD_REF, query: 'select 1' }, { audit: false })).toBeNull();
  });
});

describe('serverOf and decide', () => {
  it('reads the server out of a tool name, whatever it contains', () => {
    expect(serverOf('mcp__plugin_supabase_supabase__execute_sql')).toBe('plugin_supabase_supabase');
    expect(serverOf('mcp__claude_ai_Supabase__list_tables')).toBe('claude_ai_Supabase');
    expect(serverOf('Bash')).toBeNull();
  });

  // Until 15 Nov 2026 Bash was outside the hook too; the audit found `curl` reached production that way. Bash and
  // WebFetch are now checked for production targets; file tools never are.
  it('never refuses a tool that is not an MCP, Bash or WebFetch call', () => {
    for (const toolName of ['Read', 'Edit', 'Write', 'Grep'])
      expect(decide({ toolName, toolInput: { file_path: PROD_REF, pattern: 'https://helmsportslabs.com' }, audit: true, supabaseIds: [] })).toEqual({ deny: false });
  });

  // The three matchers are one entry (`mcp__.*|Bash|WebFetch`). Claude Code reads a matcher containing `.*` as a regex,
  // which may also match tool names that merely contain "Bash" or "WebFetch". Those must still pass: only MCP servers
  // and the exact network tools are ever refused.
  it('lets a tool that merely matches the merged matcher through', () => {
    for (const toolName of ['BashOutput', 'KillBash', 'WebFetchX'])
      expect(decide({ toolName, toolInput: { command: PROD_REF }, audit: true, supabaseIds: [] })).toEqual({ deny: false });
  });

  it('refuses Bash naming the production ref during an audit, and never outside one', () => {
    expect(decide({ toolName: 'Bash', toolInput: { command: PROD_REF }, audit: true, supabaseIds: [] }).deny).toBe(true);
    expect(decide({ toolName: 'Bash', toolInput: { command: PROD_REF }, audit: false, supabaseIds: [] })).toEqual({ deny: false });
  });
});
