// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { FigureGauge, GAUGE_END, SgChangeChip } from '../charts';
import { OverviewZones } from '../OverviewZones';
import { FormLine } from '../../../ui/FormLine';
import { POOLED_SD } from '../../../lib/stats-signal';
import { PREVIEW_PLAYER } from '../../../preview/fixtures-stats';
import type { ChPlayerProfile } from '../../../data/stats-player';
import { cssValue } from '@/test/css-value';

afterEach(cleanup);

/** Stats visuals 4.6 and decision Q4: a change is green or amber only when it clears two standard errors of the difference (CH-05). */
describe('SgChangeChip', () => {
  const chip = (se: number | null | undefined, delta: number | null = -1.3, context = 'vs previous 10', subject?: string) => {
    const { container } = render(<SgChangeChip change={{ delta, context, se }} subject={subject} code="CH-5310" />);
    return container.querySelector('.ch-sgchg')!;
  };

  it('is neutral ink with the signed number and "No clear change" inside two standard errors', () => {
    // −1.3 on an error of 0.9 clears one standard error but not two (CH-05: one painted a third of steady changes).
    expect(chip(0.9).querySelector('.ch-delta')!.className).toContain('is-flat');
    cleanup();
    const c = chip(1.7);
    expect(c.querySelector('.ch-delta')!.className).toContain('is-flat');
    expect(c.querySelector('.ch-delta')!.textContent).toBe('−1.3');
    expect(c.lastElementChild!.textContent).toBe('No clear change vs previous 10');
  });

  it('is amber or green, and says worse or better, once the change clears two standard errors', () => {
    expect(chip(0.6).querySelector('.ch-delta')!.className).toContain('is-loss');
    expect(chip(0.6).lastElementChild!.textContent).toBe('Worse than previous 10');
    cleanup();
    const up = chip(0.6, 1.3);
    expect(up.querySelector('.ch-delta')!.className).toContain('is-gain');
    expect(up.lastElementChild!.textContent).toBe('Better than previous 10');
  });

  it('never paints a change with no standard error, and never says "Improving"', () => {
    const c = chip(undefined, 4);
    expect(c.querySelector('.ch-delta')!.className).toContain('is-flat');
    expect(c.textContent).not.toMatch(/Improving/);
  });

  it('names its figure when it sits away from it, and says why there is no change', () => {
    expect(chip(1.7, -1.3, 'vs previous 10', 'SG a round').lastElementChild!.textContent).toBe('SG a round · No clear change vs previous 10');
    cleanup();
    const none = chip(null, null, 'No earlier rounds');
    expect(none.querySelector('.ch-delta')).toBeNull();
    expect(none.textContent).toBe('No earlier rounds');
    expect(none.querySelector('[data-ch-code="CH-5310"]')).not.toBeNull();
  });
});

describe('FigureGauge', () => {
  const fill = (el: Element) => el.querySelector('.ch-fg__track i') as HTMLElement;

  it('draws strokes gained on one fixed scale, so a worse value draws a longer loss (CH-13)', () => {
    // Every figure on ±6 (GAUGE_END): −0.9 is 7.5% of the track, −3.4 is 28.3%, −4.6 is 38.3%; none clamps.
    const width = (n: number) => {
      cleanup();
      const { container } = render(<FigureGauge gauge={{ kind: 'sg' }} n={n} />);
      return { w: parseFloat(fill(container).style.width), tone: fill(container).className };
    };
    expect(width(-0.9)).toEqual({ w: (0.9 / GAUGE_END) * 50, tone: 'is-loss' });
    expect(width(-3.4).w).toBeGreaterThan(width(-0.9).w);
    // The CSSOM keeps 6 significant digits (src/test/css-value.ts): 38.33333…% reads back 38.3333%.
    expect(width(-4.6).w).toBeCloseTo(parseFloat(cssValue('width', `${(4.6 / GAUGE_END) * 50}%`)), 5);
    expect(width(2.4)).toEqual({ w: (2.4 / GAUGE_END) * 50, tone: 'is-gain' });
  });

  it('putts carry no gain or loss colour: two-putting is a reference mark, not a grade (CH-13)', () => {
    cleanup();
    const { container } = render(<FigureGauge gauge={{ kind: 'putts' }} n={31} />);
    expect(fill(container).className).toBe('is-neutral');
  });

  it('colours a rate only against its mark: at or above green, below amber, no mark neutral', () => {
    const tone = (ref: number | null) => {
      cleanup();
      const { container } = render(<FigureGauge gauge={{ kind: 'rate', ref }} n={58} />);
      return fill(container).className;
    };
    expect([tone(52), tone(66), tone(null)]).toEqual(['is-gain', 'is-loss', 'is-neutral']);
  });
});

describe('FormLine', () => {
  const tone = (data: number[]) => {
    cleanup();
    const { container } = render(<FormLine data={data} label="form" />);
    return container.querySelector('.ch-form')!.getAttribute('class');
  };

  it('is ink when the newer half has not moved past the change’s standard error', () => {
    // 76, 75 against 74, 73: down 2, with a standard error of 3.6 on two rounds a half (3.6), no clear change.
    expect(tone([76, 75, 74, 74, 73])).toBe('ch-form ch-form--flat');
  });

  it('is green when scoring clearly fell and amber when it clearly rose', () => {
    // Three rounds a half on the pooled 3.6: a standard error of about 2.9, so two of them (CH-05) are cleared by a seven-stroke
    // move and not by five.
    const se = Math.sqrt(2 * (POOLED_SD.score ** 2 / 3));
    expect(2 * se).toBeLessThan(7);
    expect(2 * se).toBeGreaterThan(5);
    expect(tone([80, 80, 80, 73, 73, 73])).toBe('ch-form ch-form--gain');
    expect(tone([72, 72, 72, 79, 79, 79])).toBe('ch-form ch-form--loss');
    expect(tone([78, 78, 78, 73, 73, 73])).toBe('ch-form ch-form--flat');
  });

  it('draws lower scores higher, as its comment says', () => {
    cleanup();
    const { container } = render(<FormLine data={[80, 70]} label="form" />);
    const end = container.querySelector('circle')!;
    // The last score (70, the lower) sits near the top of the 34px box.
    expect(Number(end.getAttribute('cy'))).toBeLessThan(17);
  });
});

describe('the Overview’s strokes gained track', () => {
  const zones = (over: Partial<ChPlayerProfile['win']> = {}, coach = false) => {
    cleanup();
    const data = { ...PREVIEW_PLAYER, win: { ...PREVIEW_PLAYER.win, ...over } } as ChPlayerProfile;
    return render(<OverviewZones data={data} coach={coach} ribbon={null} />).container;
  };

  it('takes its ends from the data, always around zero, so a value above +1 is not clamped', () => {
    let c = zones({ sgPerRound: 2.4 });
    expect(c.textContent).toContain('Total strokes gained a round, −3 to +3.');
    const pin = c.querySelector('.ch-zpin span') as HTMLElement;
    expect(pin.style.left).toBe('90%');
    c = zones({ sgPerRound: -0.9 });
    expect(c.textContent).toContain('Total strokes gained a round, −1 to +1.');
  });

  it('says the change against the previous 10 in the same words as the chip', () => {
    const c = zones();
    expect(c.textContent).toContain('−1.3 · No clear change vs previous 10');
    expect(c.textContent).not.toMatch(/Down 1\.3 on the previous 10/);
  });
});

/** A5: ahead of or behind the team is decided on the values as printed, so two equal figures are level. */
describe('the Overview against the team', () => {
  const zones = (sg: number, teamSg: number, avg: number, teamAvg: number) => {
    cleanup();
    const comparisons = PREVIEW_PLAYER.comparisons.map((c) => (c.label === 'SG total' ? { ...c, team: teamSg } : c));
    const data = { ...PREVIEW_PLAYER, teamAvg, comparisons, win: { ...PREVIEW_PLAYER.win, sgPerRound: sg, avg } } as ChPlayerProfile;
    return render(<OverviewZones data={data} coach ribbon={null} />).container.textContent ?? '';
  };

  it('says level when both print alike, never "0.1 ahead"', () => {
    const text = zones(0.44, 0.36, 72.04, 71.96);
    expect(text).toContain('Team +0.4 · level with the team');
    expect(text).toContain('Team 72.0 · level with the team');
    expect(text).not.toMatch(/0\.[01] (ahead of|behind) them/);
  });

  it('gives the printed gap, and lower is better for scoring', () => {
    const text = zones(0.84, 0.36, 71.04, 71.96);
    expect(text).toContain('Team +0.4 · 0.4 ahead of them');
    expect(text).toContain('Team 72.0 · 1.0 ahead of them');
    expect(zones(-0.2, 0.36, 73.0, 71.96)).toContain('Team 72.0 · 1.0 behind them');
  });
});
