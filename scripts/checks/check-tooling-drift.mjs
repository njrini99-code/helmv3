#!/usr/bin/env node
/**
 * Fails when what the docs and settings say about the tooling stops matching what is installed.
 *
 *   1. versions     A current-instruction doc states a package version that package-lock.json does not have.
 *   2. mcp-index    .mcp.json or .claude/audit.mcp.json defines a server docs/agents/README.md does not name.
 *   3. permissions  .claude/settings.json allows or asks for an MCP server or tool that the committed snapshot of
 *                   the live tool inventory (config/mcp-tool-snapshot.json) does not have. A rule for a tool that
 *                   was renamed or removed never fires, and looks the same as one that works.
 *
 * The snapshot is refreshed from a live session by scripts/checks/refresh-mcp-tool-snapshot.mjs
 * (npm run mcp:snapshot); CI only compares against the committed file, offline. Scope and names:
 * config/tooling-drift.json.
 *
 *   node scripts/checks/check-tooling-drift.mjs          exit 1 with one line per finding
 *   node scripts/checks/check-tooling-drift.mjs --json   the findings as JSON
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, matchesGlob } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const readJson = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
const ISO_DATE = /\b20\d\d-\d\d-\d\d\b/;

/** -1, 0 or 1 comparing dotted numeric versions over the parts `a` states. */
function compareStated(installed, stated) {
  const i = installed.split(/[.-]/).map(Number);
  const s = stated.split('.').map(Number);
  for (let k = 0; k < s.length; k++) {
    if ((i[k] ?? 0) !== s[k]) return (i[k] ?? 0) > s[k] ? 1 : -1;
  }
  return 0;
}

/** Every package version claim in one line of text, with whether it holds. */
export function versionClaims(line, packages, installedOf) {
  if (ISO_DATE.test(line)) return [];
  const names = Object.keys(packages).sort((a, b) => b.length - a.length);
  const alt = names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  const re = new RegExp(`(?<![\\w/@.-])(${alt})(?:@|\\s+v?)(\\d+(?:\\.\\d+){0,2})(\\+)?(?![\\w.]*\\d)`, 'g');
  const out = [];
  for (const m of line.matchAll(re)) {
    const [text, name, stated, atLeast] = m;
    if (name === 'Next' && !/^\d\d|\./.test(stated)) continue; // "Next 7 days"
    const installed = installedOf(packages[name]);
    if (!installed) continue;
    const cmp = compareStated(installed, stated);
    out.push({ text, pkg: packages[name], stated: `${stated}${atLeast ?? ''}`, installed, ok: atLeast ? cmp >= 0 : cmp === 0 });
  }
  return out;
}

export function inScope(file, { include, exclude }) {
  return include.some((g) => matchesGlob(file, g)) && !exclude.some((g) => matchesGlob(file, g));
}

/** MCP servers defined in the configs that the index file never names in backticks. */
export function unindexedServers(configs, indexText) {
  const missing = [];
  for (const [file, cfg] of configs) {
    for (const name of Object.keys(cfg.mcpServers ?? {})) {
      if (!indexText.includes(`\`${name}\``)) missing.push({ file, name });
    }
  }
  return missing;
}

/**
 * Permission rules naming an MCP server or tool absent from the snapshot. A connector's UUID spelling
 * (config/mcp-connector-ids.json) is checked against its display-name server's tool list.
 */
export function deadPermissionRules(rules, snapshot, connectors) {
  const alias = new Map(
    connectors.filter((c) => c.display_name_prefix).map((c) => [c.id, c.display_name_prefix.replace(/^mcp__|__$/g, '')]),
  );
  const dead = [];
  for (const { list, rule } of rules) {
    const m = rule.match(/^mcp__(.+?)(?:__(.+))?$/);
    if (!m) continue;
    const server = alias.get(m[1]) ?? m[1];
    const tools = snapshot.servers[server];
    if (!tools) dead.push({ list, rule, why: `no server "${server}" in the snapshot` });
    else if (m[2] && !m[2].includes('*') && !tools.includes(m[2])) dead.push({ list, rule, why: `"${server}" has no tool "${m[2]}"` });
  }
  return dead;
}

export function run() {
  const cfg = readJson('config/tooling-drift.json');
  const findings = [];

  const lock = readJson('package-lock.json').packages ?? {};
  const installedOf = (pkg) => lock[`node_modules/${pkg}`]?.version;
  const files = execFileSync('git', ['ls-files', '*.md'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);
  for (const file of files.filter((f) => inScope(f, cfg.versionDocs))) {
    readFileSync(join(ROOT, file), 'utf8').split('\n').forEach((line, i) => {
      for (const c of versionClaims(line, cfg.packages, installedOf)) {
        if (!c.ok) findings.push({ check: 'versions', where: `${file}:${i + 1}`, detail: `"${c.text}" but ${c.pkg} is ${c.installed} in package-lock.json` });
      }
    });
  }

  const configs = cfg.mcpIndex.configs.filter((p) => existsSync(join(ROOT, p))).map((p) => [p, readJson(p)]);
  const indexText = readFileSync(join(ROOT, cfg.mcpIndex.index), 'utf8');
  for (const { file, name } of unindexedServers(configs, indexText)) {
    findings.push({ check: 'mcp-index', where: file, detail: `server \`${name}\` is not named in ${cfg.mcpIndex.index}` });
  }

  const perms = readJson(cfg.permissions.settings).permissions ?? {};
  const rules = cfg.permissions.lists.flatMap((list) => (perms[list] ?? []).map((rule) => ({ list, rule })));
  const snapshot = readJson(cfg.permissions.snapshot);
  const connectors = readJson(cfg.permissions.connectorIds).connectors ?? [];
  for (const d of deadPermissionRules(rules, snapshot, connectors)) {
    findings.push({ check: 'permissions', where: `${cfg.permissions.settings} ${d.list}`, detail: `${d.rule}: ${d.why} (${cfg.permissions.snapshot}, ${snapshot.observed_at})` });
  }
  return findings;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const findings = run();
  if (process.argv.includes('--json')) console.log(JSON.stringify(findings, null, 2));
  else if (findings.length === 0) console.log('tooling drift: none (versions, MCP index, permission rules)');
  else {
    for (const f of findings) console.error(`${f.check}: ${f.where}: ${f.detail}`);
    console.error(`\n${findings.length} finding(s). Fix the doc or setting; if a connector changed, refresh the snapshot with npm run mcp:snapshot.`);
  }
  process.exit(findings.length && !process.argv.includes('--json') ? 1 : 0);
}
