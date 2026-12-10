#!/usr/bin/env node
// PreToolUse hook, matchers `mcp__.*` and `Bash|WebFetch`. During an audit (HELM_AUDIT=1) the only database a session
// may reach is staging, through the one Supabase tool (the claude.ai connector) called with staging's project_id, and no
// tool call may name production. Outside an audit the settings entry
// exits before this file runs, so normal sessions are unchanged.
//
// Denies, while HELM_AUDIT=1:
//   - any MCP, Bash or WebFetch call whose input names the production project ref or the production site, with or
//     without a scheme (`https://helmsportslabs.com`, `//helmsportslabs.com`, `www.helmsportslabs.com/golf`); an email
//     address at the domain is not a site and stays allowed (15 Nov 2026 audit: a bare host, a protocol-relative URL,
//     WebFetch and Bash `curl` all got through);
//   - any Supabase call whose project_id is not staging (`ybmwektreyrwjscxlogv`), whatever the server is named
//     (`claude_ai_Supabase`, `supabase`, `plugin_supabase_supabase`) or listed as a Supabase account connector by id in
//     config/mcp-connector-ids.json (the account connector appears as `mcp__<uuid>__…`). Docs search names no project
//     and is allowed. One tool since 2026-12-09 (owner): the read-only staging server is gone.
//   - any Sentry or Vercel connector tool that is not a read (get, list, find, search, count, aggregate, render),
//     by name or by connector id: the audit reads production telemetry (Sentry's real-user speed data, Vercel's
//     runtime logs) and changes nothing.
// A call it cannot read during an audit is denied too: the audit is opt-in, so failing closed costs a retry, not work.
//
// Start an audit with the audit browsers in front of the repo's:
//   HELM_AUDIT=1 claude --mcp-config .claude/audit.mcp.json
// Not --strict-mcp-config: that drops the claude.ai connectors (Supabase, Sentry, Vercel; measured 2026-12-10), and
// the audit needs Sentry. The audit config's servers win over .mcp.json's of the same name, so the browsers keep
// production blocked; this hook is what pins Supabase to staging and keeps Sentry and Vercel read-only.

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const PROD_REF = 'qmnssrrolpinvwjjnufo';
export const STAGING_REF = 'ybmwektreyrwjscxlogv';
// Connector tools that take no project and read nothing of one.
const PROJECTLESS_OK = new Set(['search_docs']);
// The input is checked as JSON text, so the host can end at a quote as well as at a path or port. Any host under the
// domain counts, written with a scheme, protocol-relative or bare; one right after `@` is an email address, not a site.
const PROD_WEB = /(?<![@\w.-])(?:[a-z0-9-]+\.)*helmsportslabs\.com(?![a-z0-9-])/i;
// Built-in tools this hook also watches (settings matcher `Bash|WebFetch`): they reach the network, but are no database.
const NETWORK_TOOLS = new Set(['Bash', 'WebFetch']);
const HERE = dirname(fileURLToPath(import.meta.url));

/** The server part of `mcp__<server>__<tool>`; null for a tool that isn't an MCP tool. */
export function serverOf(toolName) {
  const name = String(toolName ?? '');
  if (!name.startsWith('mcp__')) return null;
  const rest = name.slice('mcp__'.length);
  const cut = rest.lastIndexOf('__');
  return cut > 0 ? rest.slice(0, cut) : rest;
}

/** Ids of one service's account connectors, from the one file that records them. */
export function connectorIds(service, file = resolve(HERE, '../../config/mcp-connector-ids.json')) {
  try {
    const { connectors = [] } = JSON.parse(readFileSync(file, 'utf8'));
    return [...new Set(connectors.filter((c) => c.service === service).map((c) => c.id))];
  } catch {
    return [];
  }
}

/** Ids of the Supabase account connectors. */
export function supabaseConnectorIds(file) {
  return connectorIds('Supabase', file);
}

// A Sentry or Vercel connector tool an audit may call: reads only. Anything else (update_issue, create_deployment,
// put_firewall_config, run_session_command, generate_ai_gateway_text…) changes something or spends money.
const READ_TOOL = /^(get|list|find|search|count|aggregate|render|whoami)(_|$)/;

/** The decision for one tool call: `{ deny: false }` or `{ deny: true, reason }`. */
export function decide({ toolName, toolInput, audit, supabaseIds = supabaseConnectorIds(), readOnlyIds = [...connectorIds('Sentry'), ...connectorIds('Vercel')] }) {
  if (!audit) return { deny: false };
  const server = serverOf(toolName);
  const network = NETWORK_TOOLS.has(String(toolName));
  if (server === null && !network) return { deny: false };
  const text = JSON.stringify(toolInput ?? {});
  if (text.includes(PROD_REF)) {
    return { deny: true, reason: `Audit session: this call names the production Supabase project (${PROD_REF}). Use project_id ${STAGING_REF} (staging).` };
  }
  if (PROD_WEB.test(text)) {
    return { deny: true, reason: 'Audit session: this call opens the production site (helmsportslabs.com). Audit the staging preview instead.' };
  }
  if (network) return { deny: false };
  if (/supabase/i.test(server) || supabaseIds.includes(server)) {
    const tool = String(toolName).slice(`mcp__${server}__`.length);
    if (toolInput?.project_id === STAGING_REF || PROJECTLESS_OK.has(tool)) return { deny: false };
    return { deny: true, reason: `Audit session: Supabase calls must pass project_id ${STAGING_REF} (staging); this one does not.` };
  }
  if (/sentry|vercel/i.test(server) || readOnlyIds.includes(server)) {
    const tool = String(toolName).slice(`mcp__${server}__`.length);
    if (!READ_TOOL.test(tool)) {
      return { deny: true, reason: `Audit session: Sentry and Vercel are read-only here; ${tool} is not a read.` };
    }
  }
  return { deny: false };
}

function respond(reason) {
  process.stdout.write(
    `${JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason } })}\n`,
  );
}

function main() {
  const audit = process.env.HELM_AUDIT === '1';
  if (!audit) return;
  let call;
  try {
    call = JSON.parse(readFileSync(0, 'utf8'));
  } catch {
    respond('Audit session: the guard could not read this tool call, so it is refused.');
    return;
  }
  const verdict = decide({ toolName: call.tool_name, toolInput: call.tool_input, audit });
  if (verdict.deny) respond(verdict.reason);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
