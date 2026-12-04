import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import postcss from 'postcss';
import { describe, expect, it } from 'vitest';

/**
 * W10 (motion audit 2026-12-03, Lane 3): Home's day timeline steps its now-line to the next row without moving it, and the
 * countdown chip is text that changes, never a roll or a tick. Nothing in the styles may animate either.
 */
const dir = join(process.cwd(), 'src/clubhouse/styles');
const moving = /^(transition|animation)(-name|-duration)?$/;

function movingRules(selector: RegExp): string[] {
  const found: string[] = [];
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.css'))) {
    postcss.parse(readFileSync(join(dir, f), 'utf8')).walkDecls(moving, (d) => {
      const rule = d.parent as postcss.Rule;
      if (rule.type === 'rule' && selector.test(rule.selector) && !/^(none|0m?s)$/.test(d.value.trim())) found.push(`${f}: ${rule.selector} { ${d.prop}: ${d.value} }`);
    });
  }
  return found;
}

describe('W10: the now-line and the countdown are still', () => {
  it('no row, rail or now marker in the timeline transitions or animates (the hover wash on its link aside)', () => {
    const all = movingRules(/\.ch-hm-tl(\b|__)/);
    // The probe sees the timeline's styles: its link's hover wash is there, and is the only motion.
    expect(all.some((r) => /\.ch-hm-tl__a\b/.test(r))).toBe(true);
    expect(all.filter((r) => !/\.ch-hm-tl__a\b/.test(r))).toEqual([]);
  });

  it('the countdown chip has no motion at all', () => {
    expect(movingRules(/\.ch-cd\b/)).toEqual([]);
  });
});
