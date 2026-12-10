// What is actually enforced, checked against configuration rather than prose.
//
// 2026-08-29: three rule files claimed protections that did not exist, all in
// the confident direction, all about irreversible operations —
//
//   database.md  destructive SQL "blocked by a PreToolUse hook on both the
//                file-write and MCP paths"        -> no such hook on either
//   CLAUDE.md    "a governed edit is BLOCKED"      -> Stop reports it afterward
//   shipping.md  "the hook is the only thing left" -> that hook was deleted
//
// Each was true when written and none was updated when its mechanism was
// removed. Prose cannot notice that, so the repo now resolves these claims in
// docs/CONTROL_PLANE_ENFORCEMENT.md, regenerated from live configuration.
//
// This suite pins the structure that generator depends on, and pins the three
// corrections against silent reversion. It deliberately does NOT try to prove
// that English is accurate — it proves the configuration is what the generated
// inventory says it is, and that no corrected file has gone back to asserting
// enforcement it does not have.

import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const REPO = resolve(__dirname, '../../..');
const SETTINGS = resolve(REPO, '.claude/settings.json');
const INVENTORY = resolve(REPO, 'docs/CONTROL_PLANE_ENFORCEMENT.md');
const GENERATOR = resolve(REPO, 'scripts/gen/gen-enforcement-inventory.mjs');

type Settings = {
  hooks?: Record<string, Array<{ matcher?: string; hooks?: Array<{ command?: string }> }>>;
  permissions?: { allow?: string[]; ask?: string[]; deny?: string[] };
};

const settings: Settings = JSON.parse(readFileSync(SETTINGS, 'utf-8'));
const deny = settings.permissions?.deny ?? [];
const ask = settings.permissions?.ask ?? [];

function hookRows() {
  const rows: Array<{ event: string; matcher: string; command: string }> = [];
  for (const [event, entries] of Object.entries(settings.hooks ?? {})) {
    for (const entry of entries ?? []) {
      for (const h of entry.hooks ?? []) {
        rows.push({ event, matcher: entry.matcher ?? '', command: h.command ?? '' });
      }
    }
  }
  return rows;
}

function scriptPath(command: string): string | null {
  const m = command.match(/[^\s"']*\.claude\/hooks\/[A-Za-z0-9._/-]+/);
  return m ? m[0].replace(/^"?\$\{?CLAUDE_PROJECT_DIR\}?"?/, '').replace(/^\/+/, '') : null;
}

describe('hook wiring is real', () => {
  it('every configured hook resolves to a script that exists', () => {
    // A hook pointing at a deleted file is silently inert — the exact way
    // guard-sql.sh stopped protecting anything while the docs still cited it.
    const missing = hookRows()
      .map((r) => scriptPath(r.command))
      .filter((p): p is string => p !== null)
      .filter((p) => !existsSync(resolve(REPO, p)));
    expect(missing, 'configured hooks whose script is not on disk').toEqual([]);
  });

  it('every configured hook entry is enumerable — event, matcher, command', () => {
    const rows = hookRows();
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) {
      expect(r.event, 'hook with no event').toBeTruthy();
      expect(r.command, `hook under ${r.event} with no command`).toBeTruthy();
    }
  });

  it('the only PreToolUse hook is the audit-only production guard (owner grant: full permissions outside an audit)', () => {
    // Full permissions stay the default. The one blocking hook runs only when HELM_AUDIT=1: its command exits before
    // node starts otherwise, so a normal session is never refused anything. Any other PreToolUse hook fails here.
    // The same guard also reads Bash and WebFetch in an audit (15 Nov 2026), so a shell call or a fetch cannot reach the
    // live site either.
    const blocking = hookRows().filter((r) => r.event === 'PreToolUse');
    // One entry, one matcher (merged 25 Nov 2026 from two entries that ran the same command).
    expect(blocking.map((r) => [r.matcher, scriptPath(r.command)])).toEqual([
      ['mcp__.*|Bash|WebFetch', '.claude/hooks/no-prod-in-audit.mjs'],
    ]);
    for (const row of blocking) expect(row.command).toMatch(/^\[ "\$HELM_AUDIT" = "1" \] \|\| exit 0;/);
  });

  it('no hook claims to cover MCP unless one actually matches mcp__', () => {
    // Permission rules are the entire MCP defence. If a hook is ever added for
    // it, the inventory must stop saying otherwise.
    const mcpHooks = hookRows().filter((r) => /mcp__/.test(r.matcher));
    const inventory = readFileSync(INVENTORY, 'utf-8');
    if (mcpHooks.length === 0) {
      expect(inventory).toMatch(/no hook matcher mentions mcp__/);
    } else {
      expect(inventory).not.toMatch(/no hook matcher mentions mcp__/);
    }
  });
});

describe('database access and destructive-operation permissions', () => {
  it('no Supabase tool is denied; only apply_migration asks, under both names (owner, 2026-12-09)', () => {
    expect(deny.filter((r) => /supabase|e139bbde/i.test(r))).toEqual([]);
    expect(ask.filter((r) => /supabase|e139bbde/i.test(r)).sort()).toEqual([
      'mcp__claude_ai_Supabase__apply_migration',
      'mcp__e139bbde-4728-4ed3-977f-7b1b22f4b69c__apply_migration',
    ]);
  });

  it('Vercel is never denied; exactly these MCP tools ask, under both names (owner, 2026-10-07; aliases, rolling releases, pause, firewall and domain transfer 2026-12-09)', () => {
    const isVercel = (r: string) => /vercel|fba2ada3/i.test(r);
    expect(deny.filter(isVercel)).toEqual([]);
    const tools = [
      'request_promote', 'request_rollback', 'create_deployment', 'buy_domain', 'assign_alias', 'start_rolling_release',
      'approve_rolling_release_stage', 'complete_rolling_release', 'create_or_transfer_domain', 'pause_project',
      'unpause_project', 'accept_project_transfer_request', 'put_firewall_config', 'update_firewall_config',
    ];
    // Every name here must exist in the live connector: check:tooling-drift compares the ask list with
    // config/mcp-tool-snapshot.json (deploy_to_vercel, buy_domains and buy_single_domain were removed by Vercel).
    const expected = ['mcp__claude_ai_Vercel__', 'mcp__fba2ada3-c190-4053-b91a-3e81f5296483__'].flatMap((p) => tools.map((t) => p + t));
    expect(ask.filter(isVercel).sort()).toEqual(expected.sort());
  });

  it('one Supabase tool: the claude.ai connector, no repo-level Supabase servers (owner, 2026-12-09)', () => {
    for (const file of ['.mcp.json', '.claude/audit.mcp.json']) {
      const servers = Object.keys(JSON.parse(readFileSync(resolve(REPO, file), 'utf-8')).mcpServers);
      expect(servers.filter((s) => /supabase/i.test(s)), file).toEqual([]);
    }
    expect(settings.permissions?.allow).toContain('mcp__claude_ai_Supabase');
    expect(deny).not.toContain('mcp__claude_ai_Supabase__execute_sql');
    expect(settings.permissions?.allow).toContain('Bash');
    expect(deny).not.toContain('Read(./.env.local)');
  });

  it('keeps account connector reads available', () => {
    for (const tool of ['list_tables', 'list_migrations', 'get_advisors', 'execute_sql']) {
      expect(deny).not.toContain(`mcp__claude_ai_Supabase__${tool}`);
    }
  });

  it('fallback connector namespaces are not permanently disabled', () => {
    expect(deny).not.toContain('mcp__plugin_supabase_supabase');
  });
});

describe('the generated inventory matches live configuration', () => {
  it('regenerating produces no diff (run the generator and commit it)', () => {
    // Same shape as docs:diff-check — the artifact is the source of truth and
    // a stale one fails here rather than misleading a reader.
    const r = execFileSync('node', [GENERATOR, '--check'], {
      cwd: REPO,
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    expect(r).toMatch(/matches live configuration/);
  });

  it('separates CONFIGURED / WIRED / EXERCISED / UNENFORCED rather than conflating them', () => {
    const inv = readFileSync(INVENTORY, 'utf-8');
    for (const word of ['CONFIGURED', 'WIRED', 'EXERCISED', 'UNENFORCED']) {
      expect(inv, `inventory must define and use ${word}`).toContain(word);
    }
  });
});

describe('the generated table cannot lie about its own columns', () => {
  it('escapes backslashes before delimiters', async () => {
    // CodeQL js/incomplete-sanitization, first run of the generator: esc()
    // escaped `|` but not `\`, so a value containing a backslash before a pipe
    // produced an escaped backslash followed by an UNescaped pipe — silently
    // ending the cell and shifting every column after it. The input is
    // repo-controlled config, so the risk was a mangled table rather than an
    // injection. A table that misreports its own columns is still exactly what
    // this file exists not to produce.
    const { esc } = await import('../../../scripts/gen/gen-enforcement-inventory.mjs');
    expect(esc('Write|Edit')).toBe('Write\\|Edit');
    expect(esc('a\\b')).toBe('a\\\\b');
    expect(esc('a\\|b')).toBe('a\\\\\\|b');
  });
});

describe('the three corrected claims stay corrected', () => {
  const read = (p: string) => readFileSync(resolve(REPO, p), 'utf-8');

  /**
   * A correction that records what the old text said will CONTAIN the false
   * sentence — as a quotation. That is the point of the correction, not a
   * regression. So assertions are checked against the prose with quoted spans
   * removed: what matters is whether the file still ASSERTS enforcement in its
   * own voice, not whether the words appear anywhere in it.
   *
   * Caught by this suite failing on its own fix, which is the correct order of
   * events.
   */
  const asserted = (p: string) =>
    read(p)
      .replace(/[\u201c\u201d"][^\u201c\u201d"]*[\u201c\u201d"]/g, ' ');

  it('database.md says plainly that nothing blocks destructive SQL', () => {
    const db = read('.claude/rules/database.md');
    expect(db).not.toMatch(/guard-sql/);
    expect(db).toMatch(/Nothing blocks a tool or a destructive statement/);
  });

  it('the agent-layer doc claims no Stop gate and no context gate', () => {
    // The Stop gate and the edit-time context gate were retired with their
    // hooks. The policy must say so rather than describe enforcement that
    // no longer exists.
    const a = asserted('docs/agents/README.md');
    expect(a).not.toMatch(/Stop gate (reports|rejects|checks)/);
    expect(a).not.toMatch(/A governed edit is blocked until/);
    expect(read('docs/agents/README.md')).toMatch(/No hook blocks you from finishing a/);
  });

  it('the agent-layer doc does not claim an rm guard that does not exist', () => {
    const s = asserted('docs/agents/README.md');
    expect(s).not.toMatch(/\*\*`rm -rf \.next` is blocked\.\*\*/);
    expect(s).not.toMatch(/the hook is\s+the only thing left/);
    expect(read('docs/agents/README.md')).toMatch(/Recursive `rm` is UNENFORCED/);
  });

  it('the agent-layer doc names the one owner-set tool gate (Vercel MCP asks) and no Supabase denies', () => {
    const raw = read('docs/agents/README.md');
    expect(raw).not.toMatch(/guard-(git|sql)/);
    expect(raw).toMatch(/One owner-set rule gates tools/);
    expect(raw).toMatch(/nothing denies any of them/);
    const deny = JSON.parse(read('.claude/settings.json')).permissions?.deny ?? [];
    expect(deny.filter((d: string) => /supabase|e139bbde/i.test(d))).toEqual([]);
  });

  it('the policy and rules point readers at the generated inventory', () => {
    for (const p of [
      '.claude/rules/database.md',
      'docs/agents/README.md',
      '.claude/rules/shipping.md',
    ]) {
      expect(read(p), `${p} should cite the inventory`).toContain('CONTROL_PLANE_ENFORCEMENT.md');
    }
  });
});
