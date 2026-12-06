import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// A coin (ui/Avatar) is a `span.ch-avatar`. A header rule that colours every `span` in a green bar out-specifies the
// coin's own ink and turns its initials pale on its pale fill (the Latest rounds faces, 6 Dec 2026). Such a rule must
// say `span:not(.ch-avatar)`.
const css = readFileSync(join(process.cwd(), 'src/clubhouse/styles/home.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

describe('Home: a coin on a green bar keeps its own ink', () => {
  it('no rule under .ch-hm-sec__h colours a bare span without excluding .ch-avatar', () => {
    const offenders: string[] = [];
    for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (!/(^|[;\s])color\s*:/.test(m[2] ?? '')) continue;
      for (const sel of (m[1] ?? '').split(/,(?![^()]*\))/)) {
        if (!sel.includes('.ch-hm-sec__h')) continue;
        if (/(?<![\w-])span(?![\w-.:\[])/.test(sel) && !/span:not\([^)]*\.ch-avatar/.test(sel)) offenders.push(sel.replace(/\s+/g, ' ').trim());
      }
    }
    expect(offenders).toEqual([]);
  });
});
