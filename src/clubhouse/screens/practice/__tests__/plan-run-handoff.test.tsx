import { act, cleanup, render } from '@testing-library/react';
import { LazyMotion, domMax } from 'motion/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PP_PLAN_PART } from '../../../preview/fixtures-practice-plan';

/**
 * MO-8 (motion 3 Dec 2026, coach moments): when a block ends the next one rises into Now and leaves Up next, so a coach
 * glancing from the range sees practice move on. Now's title and times and the Then line swap through ui/Swap keyed on
 * the block (settle: the old copy leaves over the quick beat, the new rises 6 px over the base beat); the block's row
 * leaves Up next through ListPresence. The handoff lands at the block's end, not at the next 30-second tick, plays no
 * haptic, and never puts the score keypad inside a swap. Reduce Motion crossfades both over 180 ms; Animations off swaps
 * at once.
 */
const motion = vi.hoisted(() => ({ mode: 'full' as 'full' | 'fade' | 'off' }));
const haptics = vi.hoisted(() => ({ haptic: vi.fn(), hapticScrub: vi.fn() }));
vi.mock('../../../lib/reduced-motion', async (orig) => ({
  ...(await orig<typeof import('../../../lib/reduced-motion')>()),
  useChReducedMotion: () => motion.mode !== 'full',
  useChMotionMode: () => motion.mode,
  chMotionModeNow: () => motion.mode,
}));
vi.mock('../../../lib/haptics', () => haptics);
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
vi.mock('@/app/golf/actions/practice-plans', () => ({ savePracticePlan: vi.fn() }));
vi.mock('@/app/golf/actions/practice-publish', () => ({ publishPracticePlan: vi.fn() }));
vi.mock('../../../ui/Toast', () => ({ useToast: () => vi.fn() }));

const { PlanRun, nextBoundary } = await import('../PlanRun');

const MIN = 60_000;
const body = PP_PLAN_PART.draft.body; // Warm-up 30, Putting rotation 60, Move 10, Holes 1 to 6 60, Pressure finish 15, Wrap 5
const start = new Date('2026-11-05T19:00:00Z');
const warmEnds = start.getTime() + 30 * MIN;
const props = { planId: 'p1', title: 'Plan', version: 3, body, zone: 'America/New_York', start };

beforeEach(() => {
  motion.mode = 'full';
  haptics.haptic.mockClear();
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/** Opens Run 10 seconds before Warm-up ends and lets the clock run just past it (before the next 30-second tick). */
function handOff() {
  const at = warmEnds - 10_000;
  vi.setSystemTime(at);
  const view = render(
    <LazyMotion features={domMax}>
      <PlanRun {...props} serverNow={at} />
    </LazyMotion>,
  );
  const shown = () => Array.from(view.container.querySelectorAll('.ch-prc-run__swap .ch-swap__body:not([aria-hidden]) .ch-prc-run__big')).map((b) => b.textContent);
  expect(shown()).toEqual(['Warm-up']);
  act(() => vi.advanceTimersByTime(10_100));
  return { view, shown };
}

const leaving = (root: ParentNode) => Array.from(root.querySelectorAll('.ch-swap__body[aria-hidden="true"]')).map((b) => b.textContent);
const upNext = (root: ParentNode) => Array.from(root.querySelectorAll('.ch-prc-run__rest li')).map((li) => ({ title: li.querySelector('b')?.textContent, leaving: li.hasAttribute('data-leaving') }));

describe('MO-8: the next block rises into Now and leaves Up next', () => {
  it('the clock ticks at the block’s end, not at the next 30-second tick', () => {
    expect(nextBoundary(body, start, warmEnds - 10_000)).toBe(warmEnds);
    expect(nextBoundary(body, start, start.getTime() - 5 * MIN)).toBe(start.getTime());
    expect(nextBoundary(body, start, start.getTime() + 181 * MIN)).toBeNull();
    const { shown } = handOff();
    expect(shown()).toEqual(['Putting rotation']);
  });

  it('motion on: the old block leaves Now while the new one arrives, the Then line swaps, and its row leaves Up next', () => {
    const { view } = handOff();
    const c = view.container;
    expect(leaving(c).some((t) => t?.includes('Warm-up'))).toBe(true);
    expect(leaving(c).some((t) => t?.includes('Then') && t.includes('Putting rotation'))).toBe(true);
    expect(c.querySelector('.ch-swap__body:not([aria-hidden]) .ch-prc-run__then')?.textContent).toContain('Move');
    expect(upNext(c)[0]).toEqual({ title: 'Putting rotation', leaving: true });
    expect(upNext(c).filter((r) => r.leaving)).toHaveLength(1);
    expect(haptics.haptic).not.toHaveBeenCalled();
  });

  it('Reduce Motion: both still hand over visibly (a crossfade, the row fading), with no haptic', () => {
    motion.mode = 'fade';
    const { view } = handOff();
    expect(leaving(view.container).some((t) => t?.includes('Warm-up'))).toBe(true);
    expect(upNext(view.container)[0]).toEqual({ title: 'Putting rotation', leaving: true });
    expect(haptics.haptic).not.toHaveBeenCalled();
  });

  it('Animations off: Now and Up next change at once', () => {
    motion.mode = 'off';
    const { view, shown } = handOff();
    expect(shown()).toEqual(['Putting rotation']);
    expect(upNext(view.container).map((r) => r.title)).not.toContain('Putting rotation');
  });

  it('a shift keeps the block, so its times change in place with no swap; the keypad is never inside a swap', () => {
    const at = warmEnds - 20 * MIN;
    vi.setSystemTime(at);
    const draw = (b = body) => (
      <LazyMotion features={domMax}>
        <PlanRun {...props} body={b} serverNow={at} />
      </LazyMotion>
    );
    const view = render(draw());
    const later = { ...body, variants: { ...body.variants, main: { blocks: body.variants.main.blocks.map((b, i) => (i === 0 ? { ...b, len: b.len + 5 } : b)) } } };
    view.rerender(draw(later as typeof body));
    expect(leaving(view.container)).toHaveLength(0);
    expect(view.container.querySelectorAll('.ch-swap')).toHaveLength(2);
    // The score keypad (RunScores) is never remounted by a handoff: no Swap wraps it.
    const src = readFileSync(join(process.cwd(), 'src/clubhouse/screens/practice/PlanRun.tsx'), 'utf8');
    for (const swap of src.match(/<Swap[\s\S]*?<\/Swap>/g) ?? []) expect(swap).not.toContain('RunScores');
    expect(src).toContain('<RunScores');
  });
});

describe('MO-8: the swap frame keeps Now’s spacing', () => {
  it('practice.css lays the swapped name and times out as the panel did', () => {
    const css = readFileSync(join(process.cwd(), 'src/clubhouse/styles/practice.css'), 'utf8');
    expect(css).toMatch(/\.ch-prc-run__swap > \.ch-swap__item > \.ch-swap__body \{\s*display: grid;\s*gap: var\(--ch-space-1\);/);
  });
});
