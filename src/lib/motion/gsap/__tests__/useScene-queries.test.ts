/**
 * ============================================================================
 * SCENE_QUERIES — exactly one breakpoint at every width, fractional included
 * ----------------------------------------------------------------------------
 * The upper bounds used to be whole pixels, so a fractional CSS width (display
 * scaling, browser zoom: a 1799px window at 125% is 1439.2px) fell between two
 * queries and matched neither. No scene ran: the gated hero stayed blank until
 * the 5s backstop. Overlap is just as bad (two competing pins), so this checks
 * both directions.
 * ========================================================================== */

import { describe, expect, it } from 'vitest';
import { SCENE_QUERIES } from '../useScene';

/** Enough of a media-query evaluator for `(min-width: Npx) and (max-width: Npx)`. */
function matches(query: string, width: number): boolean {
  return query.split(/\s+and\s+/).every((part) => {
    const m = /^\((min|max)-width:\s*([\d.]+)px\)$/.exec(part.trim());
    if (!m) throw new Error(`unexpected media feature: ${part}`);
    const bound = Number(m[2]);
    return m[1] === 'min' ? width >= bound : width <= bound;
  });
}

describe('SCENE_QUERIES', () => {
  it.each([320, 767, 767.2, 767.5, 767.9, 768, 1023.5, 1023.9, 1024, 1439.2, 1439.5, 1439.9, 1440, 2000])(
    'exactly one breakpoint matches at %spx',
    (width) => {
      const hits = Object.entries(SCENE_QUERIES).filter(([, q]) => matches(q, width));
      expect(hits.map(([bp]) => bp)).toHaveLength(1);
    },
  );

  it('avoids the `width <` range syntax that iOS 16.0-16.3 cannot parse', () => {
    for (const q of Object.values(SCENE_QUERIES)) expect(q).not.toMatch(/width\s*[<>]/);
  });
});
