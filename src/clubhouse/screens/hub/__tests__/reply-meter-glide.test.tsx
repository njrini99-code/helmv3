import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** The RSVP tally glides by transform from the left edge (motion audit 2026-12-03, lane 4): never a width or flex transition. */
describe('reply meter', () => {
  const css = readFileSync(join(__dirname, '../../../styles/hub.css'), 'utf8');
  const tsx = readFileSync(join(__dirname, '../widgets.tsx'), 'utf8');

  it('segments scale from the left and nothing transitions flex or width', () => {
    expect(css).toMatch(/\.ch-hw-meter__t > i \{[^}]*transform-origin: left center;/);
    expect(css).not.toMatch(/transition:[^;]*(flex-grow|width)/);
  });

  it('the glide runs on the base beat and the iOS curve, from the old box, only after a real change', () => {
    expect(tsx).toMatch(/translateX\(\$\{from\.x - to\.x\}px\) scaleX\(\$\{from\.w \/ to\.w\}\)/);
    expect(tsx).toMatch(/duration: CH_DUR_MS\.base, easing: CH_EASE_IOS_CSS/);
    expect(tsx).toMatch(/if \(seq === 0 \|\| reduced \|\| chMotionModeNow\(\) !== 'full'\) return;/);
  });
});
