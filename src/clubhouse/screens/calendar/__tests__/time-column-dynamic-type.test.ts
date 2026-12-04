import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Calendar tab scout (2026-12-03): the phone Day row's time column was a fixed 44px, so at a larger Dynamic Type its
 * times ("10:00", "12 AM") ran out of it. It grows with the type scale (--ch-type-k). CAL-10 (owner pick, 2026-12-03):
 * 60 type units, so the end line with its half ("→ 12:00 AM") fits, and a time never wraps.
 */
const css = readFileSync(join(process.cwd(), 'src/clubhouse/styles/calendar.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const bodies = (sel: string) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => m[1]!.replace(/\s+/g, ' ').trim() === sel).map((m) => m[2]!);

describe('the phone Day row’s time column follows Dynamic Type', () => {
  it('is 60 type units wide, not a fixed width', () => {
    const cols = bodies('.ch-calm-ev').map((b) => /grid-template-columns:\s*([^;]+);/.exec(b)?.[1]?.trim()).filter(Boolean);
    expect(cols).toEqual(['calc(60 * var(--ch-type-k)) 12px minmax(0, 1fr) auto']);
  });

  it('never wraps a time, on the Day row or the List row', () => {
    expect(bodies('.ch-calm-ev__t').some((b) => /white-space:\s*nowrap/.test(b))).toBe(true);
    expect(bodies('.ch-ag__t').some((b) => /white-space:\s*nowrap/.test(b))).toBe(true);
  });
});
