// Design-sync: pins cfg.dtsPropsFor for components whose generated props name types a
// design never sees (Clubhouse's own aliases, generics, bare React names). It rewrites
// the bodies the converter just emitted, inlining each type from its source definition.
// A pinned body no longer follows its source, so after a props change re-derive them all:
//   node .design-sync/pin-types.mjs --reset   (clears the pins)
//   <build>  ->  node .design-sync/pin-types.mjs  ->  <build>
// Without --reset it pins only components not pinned yet and keeps the rest.
// Definitions mirrored here: Segmented.tsx SegOption, ChoiceGroup.tsx ChChoice, Menu.tsx
// MenuItem, Button.tsx ChMenuTrigger, Nine.tsx ChNineHole, charts/Line.tsx ChLinePoint,
// Field.tsx ChFieldControl, DataTable.tsx DataColumn/DataRowProps. It also restores
// `| null` on props whose tsgo declaration allows null (see addNull).
import { globSync, readFileSync, writeFileSync } from 'node:fs';

const ICON = 'React.ComponentType<{ size?: number | string; strokeWidth?: number; className?: string }>';
const SUBS = [
  [/(?<![\w.])MouseEvent</g, 'React.MouseEvent<'],
  [/(?<![\w.])(ReactNode|ReactElement|CSSProperties|MutableRefObject|HTMLAttributes)\b/g, 'React.$1'],
  [/React\.ReactElement<TriggerProps, string \| JSXElementConstructor<any>>/g, 'React.ReactElement'],
  [/\bLucideIcon\b/g, ICON],
  [/\bChMenuTrigger\b/g, '{ ref: (el: HTMLButtonElement | null) => void; onClick: () => void; "aria-expanded": boolean; "aria-haspopup": "menu"; "aria-controls": string | undefined }'],
  [/\bSegOption<V>/g, '{ value: string; label: React.ReactNode; aria?: string; disabled?: boolean; className?: string }'],
  [/\bChChoice<V>/g, '{ value: string; label: string; hint?: React.ReactNode; disabled?: boolean }'],
  [/\bMenuItem\b/g, `({ kind?: "item"; label: string; icon?: ${ICON}; onSelect?: () => void; href?: string; danger?: boolean; checked?: boolean; feel?: "select" | "warning"; caption?: string; shortcut?: string; disabled?: boolean } | { kind: "separator" })`],
  [/\bChNineHole\b/g, '{ n: number; par: number | null; score: number | null }'],
  [/\bChLinePoint\b/g, '{ x: string; y: number | null; at?: number }'],
  [/\bChFieldControl\b/g, '{ id: string; "aria-describedby"?: string; "aria-invalid"?: true }'],
  [/\bDataColumn<T, K>/g, '{ id: string; header: React.ReactNode; headerLabel?: string; sortKey?: string; sortDirection?: "ascending" | "descending"; align?: "start" | "end"; headClassName?: string; className?: string | ((row: any) => string); cell: (row: any) => React.ReactNode }'],
  [/\bDataRowProps\b/g, 'React.HTMLAttributes<HTMLDivElement>'],
  // Generic type parameters the converter cannot carry: option values are strings, rows any.
  [/(?<![\w."])V(?![\w"])/g, 'string'],
  [/(?<![\w."])K(?![\w"])/g, 'string'],
  [/(?<![\w."])T(?![\w"])/g, 'any'],
];

const cfgPath = '.design-sync/config.json';
const cfg = JSON.parse(readFileSync(cfgPath, 'utf8'));
if (process.argv.includes('--reset')) {
  delete cfg.dtsPropsFor;
  writeFileSync(cfgPath, JSON.stringify(cfg, null, 2) + '\n');
  console.log('pin-types: pins cleared; rebuild, then run without --reset');
  process.exit(0);
}
const prev = cfg.dtsPropsFor ?? {};

// The converter's checker runs without strictNullChecks and drops `| null` from props
// (ScoreMark.score, DeltaChip.value). Read which props allow null from the tsgo
// declarations in dist/types and put it back.
const nullable = new Map();
for (const f of globSync('dist/types/clubhouse/ui/**/*.d.ts')) {
  const d = readFileSync(f, 'utf8');
  for (const m of d.matchAll(/export declare function (\w+)(?:<[^>]*>)?\(\{[^}]*\}: \{\n([\s\S]*?)\n\}\)/g)) {
    const names = [...m[2].matchAll(/^ {4}(\w+)\??: (.*);$/gm)].filter((x) => /(^|[|(] ?)null\b/.test(x[2])).map((x) => x[1]);
    if (names.length) nullable.set(m[1], names);
  }
}
function addNull(name, body) {
  for (const prop of nullable.get(name) ?? []) {
    body = body.replace(new RegExp(`^(  ${prop}\\??: )(.*);$`, 'm'), (all, head, t) => /\bnull\b/.test(t) ? all : `${head}${t.includes('=>') ? `(${t})` : t} | null;`);
  }
  return body;
}
const next = {};
for (const f of globSync('ds-bundle/components/*/*/*.d.ts')) {
  const name = f.split('/').at(-1).slice(0, -5);
  if (prev[name]) { next[name] = prev[name]; continue; }
  const s = readFileSync(f, 'utf8');
  const m = s.match(new RegExp(`export interface ${name}Props(?:<[^>]*>)? \\{\\n([\\s\\S]*?)\\n\\}`));
  if (!m || /\[key: string\]: unknown;/.test(m[1])) continue;
  let body = m[1];
  for (const [re, to] of SUBS) body = body.replace(re, to);
  body = addNull(name, body);
  if (body !== m[1]) next[name] = body;
}
cfg.dtsPropsFor = Object.fromEntries(Object.entries(next).sort());
writeFileSync(cfgPath, JSON.stringify(cfg, null, 2) + '\n');
console.log(`pin-types: ${Object.keys(next).length} pinned (${Object.keys(next).join(', ')})`);
