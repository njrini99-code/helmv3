import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PREVIEW_TEAM_STATS } from '../../../preview/fixtures-stats';
import type { ChTeamStats } from '../../../data/stats-team';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }) }));

const { TeamRank } = await import('../TeamRank');
const { Legs } = await import('../StatsTeamPhone');

/**
 * F1 (motion audit 2026-12-03): a window change glides Team Stats' leg bars and the rank's whiskers and dots by transform, never
 * by `left` or `width`. Each mark is laid out once at its new place; while the glide runs only `transform` changes, and at rest
 * none is set.
 */
let frames: FrameRequestCallback[] = [];
beforeEach(() => {
  frames = [];
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb));
  vi.stubGlobal('cancelAnimationFrame', () => {});
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** Run the queued frames at `ts` (the glide's clock). */
function frame(ts: number) {
  const run = frames;
  frames = [];
  act(() => run.forEach((cb) => cb(ts)));
}

const shifted = (d: ChTeamStats, by: number): ChTeamStats => ({
  ...d,
  legTotals: d.legTotals.map((v) => (v == null ? v : v + by)),
  team: { ...d.team, sgMean: d.team.sgMean == null ? 0.4 : d.team.sgMean + by },
  grid: d.grid.map((g, i) => ({ ...g, avg: g.avg == null ? g.avg : g.avg + by * (i % 3), total: g.total == null ? null : g.total + by * (i % 3), legs: g.legs.map((v) => (v == null ? v : v + by * (i % 3))) })),
});

/** The layout a mark keeps through a glide: everything but transform. */
const layout = (el: HTMLElement) => ({ left: el.style.left, right: el.style.right, width: el.style.width });

describe('F1: stat bars glide on transform only', () => {
  it('Team Stats’ leg bars: laid out at the new width at once, then a transform that comes to rest at none', () => {
    const A = PREVIEW_TEAM_STATS;
    const B = shifted(A, 0.3);
    const { container, rerender } = render(<Legs data={A} leg="total" onLeg={() => {}} />);
    const bars = () => [...container.querySelectorAll<HTMLElement>('.ch-stm-leg__v')];
    // First paint: final geometry, no transform.
    expect(bars().length).toBeGreaterThan(0);
    for (const b of bars()) expect(b.style.transform).toBe('');

    rerender(<Legs data={B} leg="total" onLeg={() => {}} />);
    const finalLayout = bars().map(layout);
    frame(0);
    frame(120);
    // Mid-glide: the layout is already the final one; the bars are drawn where they are by transform.
    expect(bars().map(layout)).toEqual(finalLayout);
    expect(bars().some((b) => /scaleX\(/.test(b.style.transform))).toBe(true);
    frame(1000);
    expect(bars().map(layout)).toEqual(finalLayout);
    for (const b of bars()) expect(b.style.transform).toBe('');
  });

  it('the rank’s whiskers scale and its dots ride a slot, with left and width fixed through the glide', () => {
    const A = PREVIEW_TEAM_STATS;
    const B = shifted(A, 0.4);
    const { container, rerender } = render(<TeamRank data={A} />);
    const whisks = () => [...container.querySelectorAll<HTMLElement>('.ch-sv-tr .ch-sv-whisk')];
    const dots = () => [...container.querySelectorAll<HTMLElement>('.ch-sv-tr__dot')];
    const slots = () => [...container.querySelectorAll<HTMLElement>('.ch-sv-tr__slot')];
    expect(dots().length).toBeGreaterThan(0);
    // Every dot sits in a rail-sized slot, which is what moves.
    expect(dots().every((d) => d.parentElement?.classList.contains('ch-sv-tr__slot'))).toBe(true);
    for (const el of [...whisks(), ...slots()]) expect(el.style.transform).toBe('');

    rerender(<TeamRank data={B} />);
    const finalWhisks = whisks().map(layout);
    const finalDots = dots().map(layout);
    frame(0);
    frame(120);
    expect(whisks().map(layout)).toEqual(finalWhisks);
    expect(dots().map(layout)).toEqual(finalDots);
    expect(slots().some((s) => /translateX\(/.test(s.style.transform))).toBe(true);
    frame(1000);
    for (const el of [...whisks(), ...slots()]) expect(el.style.transform).toBe('');
  });
});
