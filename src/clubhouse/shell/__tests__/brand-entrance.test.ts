/**
 * The brand entrance (motion audit 2026-12-03, decision 6): once per launch, done within 1.2 s, no overshoot, the iOS
 * curve only (no retired in-out ease or spring token), and only opacity and transform animated (no mask-position).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import postcss, { type AtRule, type Rule } from 'postcss';
import { describe, expect, it } from 'vitest';

const css = postcss.parse(readFileSync(join(process.cwd(), 'src/clubhouse/styles/shell.css'), 'utf8'));
const REVEAL = 520;

function animation(selector: string): string {
  let v = '';
  css.walkRules((rule: Rule) => {
    if (rule.parent?.type === 'root' && rule.selector === selector) rule.walkDecls('animation', (d) => void (v = d.value));
  });
  return v;
}
/** `calc(var(--ch-dur-reveal) * k)` or `var(--ch-dur-reveal)` in ms. */
function ms(part: string): number {
  if (part === 'var(--ch-dur-reveal)') return REVEAL;
  const m = /^calc\(var\(--ch-dur-reveal\) \* ([\d.]+)\)$/.exec(part);
  if (!m) throw new Error(`not a reveal-beat length: ${part}`);
  return REVEAL * Number(m[1]);
}
/** name, duration, ease, delay, fill. */
function parse(value: string) {
  const parts = value.match(/calc\(var\([^)]*\)[^)]*\)|var\([^)]*\)|\S+/g)!;
  return { name: parts[0]!, dur: ms(parts[1]!), ease: parts[2]!, delay: ms(parts[3]!) };
}
function keyframes(name: string): AtRule | undefined {
  let found: AtRule | undefined;
  css.walkAtRules('keyframes', (at) => {
    if (at.params === name) found = at;
  });
  return found;
}

const PARTS = ['.ch-brand__word.is-write', '.ch-brand__mark.is-write', '.ch-brand:has(.ch-brand__line.is-write)::after'];

describe('the brand entrance', () => {
  it('is done within 1.2 s, on the iOS curve', () => {
    for (const selector of PARTS) {
      const a = parse(animation(selector));
      expect(a.ease, selector).toBe('var(--ch-ease-ios)');
      expect(a.delay + a.dur, selector).toBeLessThanOrEqual(1200);
    }
  });

  it('animates only opacity and transform, with no overshoot and no write-in mask', () => {
    expect(keyframes('ch-brand-write')).toBeUndefined();
    for (const selector of PARTS) {
      const at = keyframes(parse(animation(selector)).name)!;
      at.walkDecls((d) => {
        expect(['opacity', 'transform']).toContain(d.prop);
        // Nothing passes its rest: no rotate past 0 and no scale past 1.
        if (d.prop === 'transform') expect(d.value).not.toMatch(/rotate\(\d|scale\(1\.\d*[1-9]/);
      });
    }
  });
});
