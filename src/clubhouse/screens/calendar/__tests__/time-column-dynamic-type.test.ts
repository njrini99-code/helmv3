import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Calendar tab scout (2026-12-03): the phone Day row's time column was a fixed 44px, so at a larger Dynamic Type its
 * times ("10:00", "12 AM") ran out of it. It grows with the type scale (--ch-type-k) and is never narrower than 44px.
 */
const css = readFileSync(join(process.cwd(), 'src/clubhouse/styles/calendar.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const bodies = (sel: string) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => m[1]!.replace(/\s+/g, ' ').trim() === sel).map((m) => m[2]!);

describe('the phone Day row’s time column follows Dynamic Type', () => {
  it('is max(44px, 44 type units) wide, not a fixed 44px', () => {
    const cols = bodies('.ch-calm-ev').map((b) => /grid-template-columns:\s*([^;]+);/.exec(b)?.[1]?.trim()).filter(Boolean);
    expect(cols).toEqual(['max(44px, calc(44 * var(--ch-type-k))) 12px minmax(0, 1fr) auto']);
  });
});
