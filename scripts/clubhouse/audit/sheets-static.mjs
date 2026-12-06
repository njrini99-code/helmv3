#!/usr/bin/env node
// Static audit of Clubhouse's pop-ups (Modal, FormSheet, ListSheet, PracticeSheet, ActionSheet, PhoneScreen) and the forms in
// them. No browser, no dev server: it reads the stylesheets, resolves the design tokens (light, dark and the phone's overrides)
// and reports what a phone would likely show. It is a net, not a judge: every row is a CANDIDATE to read, and the cascade is
// approximated (the rightmost compound of a selector, ranked by specificity then source order, pseudo-states left out). The
// painted truth is scripts/clubhouse/audit/contrast.mjs on a phone; this finds where to point it.
//
//   node scripts/clubhouse/audit/sheets-static.mjs [--out <dir>] [--json] [--all] [--mix] [--raw] [--root <checkout>]
//   --all keeps semantic tints (warning, danger, selected) in CARD-EDGE; --root reads another checkout (to replay an old tree).
//
// Checks (phone values; contrast in light and dark):
//   CARD-EDGE    a class that paints a card-like background (rounded, opaque) within 1.12:1 of its sheet's own paper and with no
//                shadow, border or ring: "no contrast with these cards" (6 Dec 2026, the New plan sheet).
//   SURFACE-MIX  (--mix only: noisy, it unions every class named in the file) one sheet paints with several unrelated background tokens (cards, wells and raw colours mixed).
//   TEXT-SMALL   a form or control class whose phone text resolves under 15px (labels, keys, fields, chips, switches).
//   CONTROL-SMALL a control-like class under 44px tall with no 44px hit area behind it.
//   RAW-COLOUR   (--raw only; the raw-colour ratchets own it) a hex or rgb colour in a sheet class instead of a --ch-* token.
//   SHEET-FIT    a sheet with three or more fields that is not full height on a phone (a half sheet), or that still opens at medium.
import { readFileSync, readdirSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';

const HERE = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const rootArg = process.argv.includes('--root') ? process.argv[process.argv.indexOf('--root') + 1] : null;
const ROOT = rootArg ?? HERE;
const SRC = join(ROOT, 'src/clubhouse');
const STYLES = join(SRC, 'styles');
const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const arg = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);
const today = new Date().toISOString().slice(0, 10);
const OUT = arg('--out', join(homedir(), 'helm-audit-runs', `${today}-sheets-audit`));

// ---------------------------------------------------------------- tokens
const PHONE_Q = /max-width:\s*8\d\d\s*px|pointer:\s*coarse/;
const DESK_Q = /min-width:\s*8\d\d\s*px/;
const mediaKind = (params) => (PHONE_Q.test(params) && !DESK_Q.test(params) ? 'phone' : DESK_Q.test(params) && !PHONE_Q.test(params) ? 'desk' : 'skip');

const maps = { light: new Map(), dark: new Map(), phone: new Map() };
{
  const root = postcss.parse(readFileSync(join(STYLES, 'tokens.css'), 'utf8'));
  root.walkRules((r) => {
    const at = r.parent?.type === 'atrule' ? r.parent : null;
    if (at && at.name !== 'media') return;
    const kind = at ? mediaKind(at.params) : 'any';
    if (kind === 'skip' || kind === 'desk') return;
    const sel = r.selector;
    const dark = /data-fw-theme=['"]dark['"]/.test(sel);
    if (!dark && !/\[data-ui=['"]clubhouse['"]\]|:root/.test(sel)) return;
    const target = dark ? maps.dark : kind === 'phone' ? maps.phone : maps.light;
    r.walkDecls(/^--/, (d) => target.set(d.prop, d.value));
  });
}
function lookup(name, theme, phone) {
  if (theme === 'dark' && maps.dark.has(name)) return maps.dark.get(name);
  if (phone && maps.phone.has(name)) return maps.phone.get(name);
  return maps.light.get(name);
}
function resolve(value, theme = 'light', phone = true, depth = 0) {
  if (value == null || depth > 12) return null;
  let out = value;
  for (let guard = 0; guard < 24 && /var\(/.test(out); guard++) {
    out = out.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^()]*(?:\([^()]*\)[^()]*)*))?\)/g, (_, name, fb) => {
      const v = lookup(name, theme, phone);
      return v != null ? v : (fb ?? 'UNRESOLVED');
    });
  }
  return /UNRESOLVED/.test(out) ? null : out.trim();
}

// ---------------------------------------------------------------- colour
function parseColor(str) {
  if (!str) return null;
  const s = str.trim().toLowerCase();
  if (s === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
  let m = s.match(/^#([0-9a-f]{3,8})$/);
  if (m) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join('');
    if (h.length !== 6 && h.length !== 8) return null;
    return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1 };
  }
  m = s.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*(?:[,/]\s*([\d.]+%?))?\s*\)$/);
  if (m) {
    let a = m[4] == null ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
    return { r: +m[1], g: +m[2], b: +m[3], a };
  }
  return null;
}
const over = (top, under) => ({
  r: top.r * top.a + under.r * (1 - top.a),
  g: top.g * top.a + under.g * (1 - top.a),
  b: top.b * top.a + under.b * (1 - top.a),
  a: 1,
});
const lum = ({ r, g, b }) => {
  const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const ratio = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const colorOf = (value, theme, under) => {
  const c = parseColor(resolve(value, theme));
  if (!c) return null;
  return c.a < 1 ? (under ? over(c, under) : null) : c;
};

// ---------------------------------------------------------------- stylesheets
let order = 0;
const byClass = new Map(); // class -> entries
const PSEUDO_STATE = /::|:(hover|focus|focus-visible|focus-within|active|disabled|checked|invalid|placeholder-shown|first-child|last-child|nth-)|\[data-ch-pressed|\[aria-(pressed|checked|selected|current)|\.is-(on|active|selected)/;

function splitCompounds(sel) {
  const out = [];
  let depth = 0;
  let cur = '';
  for (const ch of sel) {
    if ('([{'.includes(ch)) depth++;
    if (')]}'.includes(ch)) depth--;
    if (depth === 0 && (ch === ' ' || ch === '>' || ch === '+' || ch === '~')) {
      if (cur) out.push(cur);
      cur = '';
    } else cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}
function specificity(sel) {
  const s = sel.replace(/:where\([^)]*\)/g, '').replace(/::?[\w-]+\([^)]*\)/g, (m) => (/^:(is|not|has)/.test(m) ? '.x' : ':x'));
  const ids = (s.match(/#[\w-]+/g) || []).length;
  const cls = (s.match(/\.[\w-]+|\[[^\]]+\]|:[\w-]+/g) || []).length;
  const el = (s.replace(/\[[^\]]*\]/g, '').match(/(^|[\s>+~])[a-z][\w-]*/g) || []).length;
  return ids * 10000 + cls * 100 + el;
}

for (const file of readdirSync(STYLES).filter((f) => f.endsWith('.css') && f !== 'tokens.css')) {
  const root = postcss.parse(readFileSync(join(STYLES, file), 'utf8'));
  root.walkRules((r) => {
    let kind = 'any';
    for (let p = r.parent; p && p.type !== 'root'; p = p.parent) {
      if (p.type !== 'atrule') continue;
      if (p.name === 'media') {
        const k = mediaKind(p.params);
        if (k === 'skip') return;
        if (k !== 'any') kind = k;
      } else if (p.name === 'container' || p.name === 'supports' || p.name === 'keyframes') {
        if (p.name === 'keyframes') return;
        if (p.name === 'container') return;
      }
    }
    const decls = new Map();
    r.walkDecls((d) => decls.set(d.prop, d.value));
    order++;
    for (const sel of r.selectors) {
      if (PSEUDO_STATE.test(sel)) continue;
      const compounds = splitCompounds(sel);
      const subject = compounds[compounds.length - 1] ?? '';
      const subjectNoNot = subject.replace(/:not\([^)]*\)/g, '');
      const classes = [...subjectNoNot.matchAll(/\.([\w-]+)/g)].map((m) => m[1]);
      for (const cls of classes) {
        if (!byClass.has(cls)) byClass.set(cls, []);
        byClass.get(cls).push({ file, line: r.source?.start?.line ?? 0, sel, kind, spec: specificity(sel), order, decls, nested: compounds.length > 1 });
      }
    }
  });
}
// A class whose ::before or ::after is an absolutely positioned box reaches further than it draws (the hit-area pattern).
const reach = new Set();
for (const file of readdirSync(STYLES).filter((f) => f.endsWith('.css') && f !== 'tokens.css')) {
  postcss.parse(readFileSync(join(STYLES, file), 'utf8')).walkRules((r) => {
    if (!/::(?:before|after)/.test(r.selector)) return;
    let abs = false;
    r.walkDecls('position', (d) => (abs ||= d.value === 'absolute'));
    if (!abs) return;
    for (const sel of r.selectors) for (const m of sel.matchAll(/\.([\w-]+)(?=[^.\s]*::(?:before|after))/g)) reach.add(m[1]);
  });
}
const effective = (cls, prop, phone = true) => {
  let best = null;
  for (const e of byClass.get(cls) ?? []) {
    if (!e.decls.has(prop)) continue;
    if (phone ? e.kind === 'desk' : e.kind === 'phone') continue;
    if (!best || e.spec > best.spec || (e.spec === best.spec && e.order > best.order)) best = e;
  }
  return best ? { value: best.decls.get(prop), at: `${best.file}:${best.line}`, sel: best.sel, nested: best.nested, spec: best.spec, order: best.order } : null;
};

// ---------------------------------------------------------------- sheets in the source
const KINDS = ['Modal', 'FormSheet', 'ListSheet', 'PracticeSheet', 'ActionSheet', 'PhoneScreen'];
const PANEL = { Modal: '--ch-sheet-bg', FormSheet: '--ch-bg-page', ListSheet: '--ch-bg-page', PracticeSheet: '--ch-bg-page', ActionSheet: '--ch-card-bg', PhoneScreen: '--ch-bg-page' };
function walk(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) {
      if (['__tests__', 'preview', 'node_modules'].includes(e.name)) continue;
      walk(p, out);
    } else if (/\.tsx$/.test(e.name)) out.push(p);
  }
  return out;
}
const FIELD = /<(Input|Textarea|DateField|TimeField|Select|PickerField|CoursePicker|Segmented)\b|type="checkbox"|<select\b|<input\b|<textarea\b/g;
const sheets = [];
for (const f of walk(SRC)) {
  const text = readFileSync(f, 'utf8');
  const rel = relative(ROOT, f);
  if (rel.endsWith('ui/Modal.tsx') || rel.endsWith('ui/FormSheet.tsx')) continue;
  const fields = (text.match(FIELD) || []).length;
  const classes = new Set([...text.matchAll(/\bch-[a-z0-9]+(?:[_-]+[a-z0-9]+)*/g)].map((m) => m[0]));
  // Classes worn together on one element (a className string): a sibling class may supply what this one lacks (the base
  // .ch-surface carries the card elevation its --card variant leaves out).
  const live = new Set();
  for (const m of text.matchAll(/<(?:button|a|Link|label|input|select|summary|NewEventLink)\b[^>]*?class(?:Name)?=(?:"([^"]*)"|\{`([^`]*)`\}|\{'([^']*)'\s*\+)/g))
    for (const x of (m[1] ?? m[2] ?? m[3]).matchAll(/\bch-[a-z0-9]+(?:[_-]+[a-z0-9]+)*/g)) live.add(x[0]);
  const co = new Map();
  for (const m of text.matchAll(/class(?:Name)?=(?:"([^"]*)"|\{`([^`]*)`\}|\{'([^']*)'\s*\+)/g)) {
    const list = [...(m[1] ?? m[2] ?? m[3]).matchAll(/\bch-[a-z0-9]+(?:[_-]+[a-z0-9]+)*/g)].map((x) => x[0]);
    for (const c of list) co.set(c, [...(co.get(c) ?? []), ...list.filter((x) => x !== c)]);
  }
  for (const k of KINDS) {
    for (const m of text.matchAll(new RegExp(`<${k}\\b`, 'g'))) {
      const tag = text.slice(m.index, m.index + 700);
      const head = tag.slice(0, tag.search(/\n\s*>|\/>|\n\s{0,12}\w+[^=\n]*\n/) > 0 ? tag.search(/\n\s*>|\/>/) : 400);
      const line = text.slice(0, m.index).split('\n').length;
      sheets.push({
        kind: k,
        file: rel,
        line,
        fields,
        full: /\bfull\b(?!\w)/.test(head) || /className="[^"]*(?:full|ed-sheet)/.test(head),
        medium: /\bmediumDetent\b/.test(head),
        detent: (head.match(/\bdetent=\{?([\d.]+)/) || [])[1] ?? null,
        classes: [...classes],
        co,
        live,
      });
    }
  }
}

// ---------------------------------------------------------------- checks
const FORMISH = /(__lbl|label|__b\b|btn|button|input|field|pill|chip|opt\b|opt__|switch|tab\b|__t\b|key\b|row\b|title|name|link|act)/;
const CONTROL = /(btn|button|input|select|pill|chip|__b$|switch|opt$|key$|textarea|field$)/;
const HIT_OK = /^ch-(btn|seg|pill|switch|iconbtn|hm-link|msp-link|menu__item)/;
const TINT = /--ch-(?:warning|danger|loss|gain|success|info|error|selected|sel\b|green-(?:25|50|100)|ledger-row|feature-icon|bubble|champagne)|rgb\([^)]*\/\s*0?\.\d+\)/;
// Reviewed and left as drawn: the class and why. A reason is required so the list is read, not just grown.
const KNOWN_OK = new Map([
  ['ch-cl-rv__tab', 'a fixed 52 by 46 day tile whose one letter keeps its size under Dynamic Type (classes.css)'],
  ['ch-hm-link', "Home's 'See all' link on the page, footnote role; the page, not a pop-up"],
]);
const SHEET_OK = new Map([['src/clubhouse/screens/practice/builder/Builder.tsx:969', 'Add drill: a list to pick from, not a form; its field count is the whole file']]);
const findings = [];
const add = (f) => findings.push(f);

const sizeOf = (cls) => {
  const font = effective(cls, 'font');
  const fs = effective(cls, 'font-size');
  // The shorthand and the longhand are one cascade: the later or more specific of the two sets the size.
  const use = fs && font ? (font.spec > fs.spec || (font.spec === fs.spec && font.order > fs.order) ? font : fs) : (fs ?? font);
  if (!use) return null;
  const v = resolve(use.value, 'light', true);
  if (!v) return null;
  let m = v.match(/^(?:\d{3}\s+)?calc\(\s*([\d.]+)\s*\*/) || v.match(/^(?:\d{3}\s+)?([\d.]+)px/) || v.match(/^calc\(\s*([\d.]+)\s*\*/) || v.match(/^([\d.]+)px/);
  return m ? { px: parseFloat(m[1]), at: use.at } : null;
};
const heightOf = (cls) => {
  const out = [];
  for (const p of ['height', 'min-height']) {
    const e = effective(cls, p);
    if (!e) continue;
    const v = resolve(e.value, 'light', true) ?? e.value;
    const m = v.match(/^calc\(\s*([\d.]+)\s*\*/) || v.match(/^([\d.]+)px/);
    if (m) out.push({ px: parseFloat(m[1]), at: e.at, prop: p });
  }
  return out;
};

for (const s of sheets) {
  const panelVar = PANEL[s.kind];
  const surfaces = new Map();
  const seenCls = new Set();
  for (const cls of s.classes) {
    if (seenCls.has(cls) || !byClass.has(cls)) continue;
    seenCls.add(cls);
    // surface inventory + card edge
    const bg = effective(cls, 'background') ?? effective(cls, 'background-color');
    if (bg && !/gradient|url\(|none|inherit|transparent/.test(bg.value)) {
      const tok = (bg.value.match(/var\(\s*(--[\w-]+)/) || [])[1] ?? (/#|rgb/.test(bg.value) ? 'RAW' : bg.value.slice(0, 24));
      surfaces.set(tok, [...(surfaces.get(tok) ?? []), cls]);
      const radius = effective(cls, 'border-radius');
      const rpx = radius ? parseFloat((resolve(radius.value, 'light', true) ?? radius.value).match(/([\d.]+)px/)?.[1] ?? '0') : 0;
      const shadow = effective(cls, 'box-shadow');
      const border = effective(cls, 'border') ?? effective(cls, 'border-top');
      const isShadow = (e) => e && !/^none$|^0 0 0 0 transparent$/.test((resolve(e.value) ?? e.value).trim());
      const siblingEdge = (s.co.get(cls) ?? []).some((c) => isShadow(effective(c, 'box-shadow')));
      const edged = siblingEdge || (shadow && !/^none$|^0 0 0 0 transparent$/.test(resolve(shadow.value) ?? shadow.value)) || (border && !/^(0|none)\b/.test(border.value));
      // A well nested in a card is recessed on purpose (page, card, well): only a card on the sheet itself is judged.
      const wellInCard = bg.nested && /--ch-(?:well-bg|bg-subtle)/.test(bg.value);
      if (rpx >= 10 && !/(__bar|__track|-frame$|__ic$|__tag$|__n$)/.test(cls) && !s.kind.startsWith('PhoneScreen') && !wellInCard && (flag('--all') || !TINT.test(bg.value))) {
        const row = { check: 'CARD-EDGE', sheet: `${s.kind} ${s.file}:${s.line}`, cls, at: bg.at, nested: bg.nested, bg: bg.value, edged: !!edged };
        for (const theme of ['light', 'dark']) {
          const panel = colorOf(`var(${panelVar})`, theme);
          const c = colorOf(bg.value, theme, panel);
          if (panel && c) row[theme] = +ratio(c, panel).toFixed(2);
        }
        const worst = Math.min(row.light ?? 99, row.dark ?? 99);
        if (worst < 1.12 && !edged) add({ ...row, severity: worst < 1.05 ? 'high' : 'medium', worst });
      }
    }
    // raw colour (opt-in: the raw-colour and dark-colour ratchets in src/clubhouse/__tests__ already own this, per file)
    if (flag('--raw')) for (const p of ['color', 'background', 'background-color', 'border-color']) {
      const e = effective(cls, p);
      if (e && /#[0-9a-f]{3,8}\b|rgba?\(/i.test(e.value) && !/var\(/.test(e.value)) add({ check: 'RAW-COLOUR', severity: 'low', sheet: `${s.kind} ${s.file}:${s.line}`, cls, at: e.at, prop: p, value: e.value.slice(0, 40) });
    }
    // text size
    if (FORMISH.test(cls) && (s.live.has(cls) || /(lbl|label|title|name|note)/.test(cls)) && !KNOWN_OK.has(cls)) {
      const sz = sizeOf(cls);
      if (sz && sz.px < 15 && sz.px >= 8) add({ check: 'TEXT-SMALL', severity: sz.px <= 13 ? 'medium' : 'low', sheet: `${s.kind} ${s.file}:${s.line}`, cls, at: sz.at, px: sz.px });
    }
    // control height
    if (CONTROL.test(cls) && !HIT_OK.test(cls) && !reach.has(cls) && s.live.has(cls)) {
      for (const h of heightOf(cls)) if (h.px < 44 && h.px >= 16) add({ check: 'CONTROL-SMALL', severity: 'low', sheet: `${s.kind} ${s.file}:${s.line}`, cls, at: h.at, px: h.px, prop: h.prop });
    }
  }
  // surface mix: more than 3 different background tokens in one sheet file
  if (flag('--mix') && surfaces.size > 3) add({ check: 'SURFACE-MIX', severity: 'low', sheet: `${s.kind} ${s.file}:${s.line}`, tokens: [...surfaces.keys()], detail: [...surfaces].map(([t, c]) => `${t} (${c.slice(0, 3).join(', ')})`) });
  // fit (a picker list opened at 80% is a choice, not a form: its field count is the whole file's)
  if (s.fields >= 3 && ['FormSheet', 'PracticeSheet', 'Modal'].includes(s.kind) && !s.full && !SHEET_OK.has(`${s.file}:${s.line}`) && (s.medium || (s.detent && parseFloat(s.detent) < 0.9))) add({ check: 'SHEET-FIT', severity: s.medium ? 'high' : 'medium', sheet: `${s.kind} ${s.file}:${s.line}`, fields: s.fields, medium: s.medium, detent: s.detent, note: s.medium ? 'opens at medium' : s.detent ? `phone detent ${s.detent}` : 'not full height on a phone' });
}

// de-duplicate the same class/check across several sheets in one file
const key = (f) => [f.check, f.cls ?? '', f.at ?? '', f.sheet?.split(':')[0] ?? ''].join('|');
const seen = new Set();
const unique = findings.filter((f) => {
  const k = key(f) + (f.check === 'SURFACE-MIX' || f.check === 'SHEET-FIT' ? f.sheet : '');
  if (seen.has(k)) return false;
  seen.add(k);
  return true;
});

// ---------------------------------------------------------------- report
const sev = { high: 0, medium: 1, low: 2 };
unique.sort((a, b) => sev[a.severity] - sev[b.severity] || a.check.localeCompare(b.check) || (a.worst ?? 0) - (b.worst ?? 0));
const counts = {};
for (const f of unique) counts[`${f.check}/${f.severity}`] = (counts[`${f.check}/${f.severity}`] ?? 0) + 1;
const inv = {};
for (const s of sheets) inv[s.kind] = (inv[s.kind] ?? 0) + 1;

const md = [];
md.push(`# Sheets and forms: static audit (${today})`, '');
md.push(`Read-only: no browser, no dev server. ${sheets.length} sheet or dialog sites in ${new Set(sheets.map((s) => s.file)).size} files (${Object.entries(inv).map(([k, v]) => `${k} ${v}`).join(', ')}).`);
md.push('Phone values; contrast is computed from the resolved tokens in light and dark. Every row is a CANDIDATE: the cascade is approximated, so read the rule before changing it. The painted truth is `contrast.mjs` on a phone.', '');
md.push('| check | high | medium | low |', '| --- | --- | --- | --- |');
for (const c of ['CARD-EDGE', 'SHEET-FIT', 'TEXT-SMALL', 'CONTROL-SMALL', 'RAW-COLOUR']) md.push(`| ${c} | ${counts[`${c}/high`] ?? 0} | ${counts[`${c}/medium`] ?? 0} | ${counts[`${c}/low`] ?? 0} |`);
md.push('');
for (const c of ['CARD-EDGE', 'SHEET-FIT', 'TEXT-SMALL', 'CONTROL-SMALL', 'SURFACE-MIX', 'RAW-COLOUR']) {
  const rows = unique.filter((f) => f.check === c);
  if (!rows.length) continue;
  md.push(`## ${c} (${rows.length})`, '');
  for (const f of rows.slice(0, c === 'RAW-COLOUR' ? 25 : 60)) {
    if (c === 'CARD-EDGE') md.push(`- ${f.severity} \`.${f.cls}\` ${f.bg} is ${f.light}:1 (light) / ${f.dark}:1 (dark) on its sheet, ${f.edged ? 'edged' : 'no shadow or border'}${f.nested ? ' (rule is nested: may sit inside a card, check)' : ''}. ${f.at}. In ${f.sheet}`);
    else if (c === 'SHEET-FIT') md.push(`- ${f.severity} ${f.sheet}: ${f.fields} fields, ${f.note}`);
    else if (c === 'TEXT-SMALL') md.push(`- ${f.severity} \`.${f.cls}\` ${f.px}px. ${f.at}. In ${f.sheet}`);
    else if (c === 'CONTROL-SMALL') md.push(`- \`.${f.cls}\` ${f.prop} ${f.px}px. ${f.at}. In ${f.sheet}`);
    else if (c === 'SURFACE-MIX') md.push(`- ${f.sheet}: ${f.tokens.length} backgrounds: ${f.detail.join('; ')}`);
    else md.push(`- \`.${f.cls}\` ${f.prop}: ${f.value}. ${f.at}. In ${f.sheet}`);
  }
  if (rows.length > 60) md.push(`- … ${rows.length - 60} more in the JSON`);
  md.push('');
}
if (!existsSync(OUT)) mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'REPORT.md'), md.join('\n'));
writeFileSync(join(OUT, 'findings.json'), JSON.stringify({ date: today, sheets: sheets.map((s) => ({ ...s, classes: undefined, co: undefined, live: undefined })), findings: unique }, null, 1));
console.log(`sheets-static: ${sheets.length} sheet sites, ${unique.length} candidates`);
for (const [k, v] of Object.entries(counts).sort()) console.log(`  ${k}: ${v}`);
console.log(`wrote ${join(OUT, 'REPORT.md')}`);
if (flag('--json')) console.log(JSON.stringify(counts));
