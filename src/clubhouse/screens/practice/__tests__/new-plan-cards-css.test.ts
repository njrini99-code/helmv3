import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Owner, 6 Dec 2026: the New plan sheet's cards had no contrast and its components were different colours. On a phone the
// sheet is the linen page, so its cards are card paper on the card elevation, and a list inside a card is a well in it.
const css = readFileSync(join(process.cwd(), 'src/clubhouse/styles/practice.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rule = (selector: string): string => {
  const at = css.indexOf(`${selector} {`);
  expect(at, selector).toBeGreaterThan(-1);
  return css.slice(at, css.indexOf('}', at));
};

describe('Practice: New plan on a phone, one set of surfaces', () => {
  it('its cards are card paper on the card elevation', () => {
    const r = rule('.ch-fsheet .ch-prc-pick,\n.ch-fsheet .ch-prc-grp');
    expect(r).toContain('background: var(--ch-card-bg)');
    expect(r).toContain('box-shadow: var(--ch-elevation-card)');
  });
  it('a list inside a card is the recessed well, not the card again', () => {
    const r = rule('.ch-fsheet .ch-prc-pick__more .ch-prc-grp');
    expect(r).toContain('background: var(--ch-well-bg-flat)');
    expect(r).toContain('box-shadow: none');
  });
  it('rows part on the strong rule and the chips take the control edge', () => {
    expect(rule('.ch-fsheet .ch-prc-opt + .ch-prc-opt,\n.ch-fsheet .ch-prc-opt-w + .ch-prc-opt-w')).toContain('border-top-color: var(--ch-separator-strong)');
    expect(rule('.ch-fsheet .ch-prc-ask .ch-pill')).toContain('--ch-border-subtle: var(--ch-border-control)');
  });
  it('the desk modal keeps the well colour: nothing above applies outside .ch-fsheet', () => {
    expect(rule('.ch-prc-grp')).toContain('background: var(--ch-well-bg-flat)');
    expect(rule('.ch-prc-pick')).toContain('background: var(--ch-well-bg-flat)');
  });
});
