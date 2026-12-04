import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import postcss from 'postcss';
import { describe, expect, it } from 'vitest';

/**
 * L6 (motion audit 2026-12-03), fixed on the phone (scout, #2729): the day a save landed on is washed at once, then the
 * wash fades on the reveal beat, opacity on a layer only. The desk washes its Month cell and Week/Day column; the phone
 * now washes the saved event's own row (`.ch-calm-agenda > li[data-ch-saved]`, MO-9 B), or its day agenda when that row
 * is not in the list, inside the phone block.
 */
const css = readFileSync(join(process.cwd(), 'src/clubhouse/styles/calendar.css'), 'utf8');
const decls = (selector: string) => {
  const out: Record<string, string> = {};
  postcss.parse(css).walkRules((r) => {
    if (r.selector === selector) r.walkDecls((d) => void (out[d.prop] = d.value));
  });
  return out;
};

describe('L6, MO-9 B: the phone row (or its day agenda) takes the saved-day wash', () => {
  it('the row: a layer behind it, under its top seam, clear at rest, fading on the reveal beat on ease-out', () => {
    expect(decls('.ch-calm-agenda > li')).toMatchObject({ position: 'relative', isolation: 'isolate' });
    expect(decls('.ch-calm-agenda > li::before')).toMatchObject({ position: 'absolute', inset: 'var(--ch-hairline-w) 0 0', 'z-index': '-1', opacity: '0', 'pointer-events': 'none', transition: 'opacity var(--ch-dur-reveal) var(--ch-ease-out)' });
    expect(decls('.ch-calm-agenda > li[data-ch-saved]::before')).toEqual({ opacity: '1', transition: 'none' });
  });

  it('a layer behind the rows, clear at rest, fading on the reveal beat on ease-out', () => {
    expect(decls('.ch-calm-agenda::before')).toMatchObject({ position: 'absolute', 'z-index': '-1', opacity: '0', 'pointer-events': 'none', transition: 'opacity var(--ch-dur-reveal) var(--ch-ease-out)' });
    expect(decls('.ch-calm-agenda')).toMatchObject({ position: 'relative', isolation: 'isolate' });
  });

  it('shown at once while the day is marked saved, as the desk cell is', () => {
    expect(decls('.ch-calm-agenda[data-ch-saved]::before')).toEqual({ opacity: '1', transition: 'none' });
    expect(decls('.ch-mo__gc[data-ch-saved]::after')).toEqual({ opacity: '1', transition: 'none' });
  });
});
