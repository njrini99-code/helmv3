import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CH_EASE_IOS, chBezier } from '../../../lib/motion';

/**
 * W9 (motion audit 2026-12-03, Lane 3): a range change on the scoring chart morphs its line on the iOS curve token (the chart's
 * own `1 - (1 - t)^3.2` is retired), the scrub readout stays plain tabular text that never rolls, and the scrub haptic stays.
 */
const src = readFileSync(join(process.cwd(), 'src/clubhouse/screens/stats/ScoringFeatureChart.tsx'), 'utf8');

describe('W9: the scoring chart’s range change', () => {
  it('eases on the iOS curve token, not a private power curve', () => {
    expect(src).toMatch(/const morphEase = chBezier\(CH_EASE_IOS\);/);
    expect(src.replace(/\/\/.*|\/\*[\s\S]*?\*\//g, '')).not.toMatch(/\*\*\s*3\.2|Math\.pow\([^)]*3\.2/);
    const ease = chBezier(CH_EASE_IOS);
    expect(ease(0)).toBeCloseTo(0);
    expect(ease(1)).toBeCloseTo(1);
    // Decelerating: well past halfway at the midpoint, and never past the end.
    expect(ease(0.5)).toBeGreaterThan(0.7);
    for (let t = 0; t <= 1; t += 0.05) expect(ease(t)).toBeLessThanOrEqual(1.0001);
  });

  it('keeps the readout plain (no digit roll) and the scrub haptic', () => {
    expect(src).not.toMatch(/DigitRoll/);
    expect(src).toMatch(/hapticScrub\('step'\)/);
  });
});
