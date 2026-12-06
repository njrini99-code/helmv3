import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { LazyMotion, domMax } from 'motion/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChMessagesApi } from '../../api/types';
import type { ChMsg, ChReaction } from '../../model';
import { BubbleReactions, type BubbleActions } from '../bubble-actions';

vi.mock('@/hooks/golf/use-appearance-preferences', () => ({ useAppearancePreferences: () => ({ showAnimations: true }) }));

const api = { viewer: { userId: 'me', name: 'Me' }, react: vi.fn() } as unknown as ChMessagesApi;
const msg = { id: 'm1', mine: false } as ChMsg;
const rx = (key: string, count = 1): ChReaction => ({ key, count, mine: false, userIds: [] }) as unknown as ChReaction;

const animate = vi.fn((..._a: unknown[]) => ({ cancel: vi.fn(), finished: Promise.resolve() }) as unknown as Animation);
const original = Element.prototype.animate;
beforeEach(() => {
  animate.mockClear();
  Element.prototype.animate = animate as unknown as typeof Element.prototype.animate;
});
afterEach(() => {
  cleanup();
  Element.prototype.animate = original;
});

const view = (reacts: ChReaction[]) => (
  <LazyMotion features={domMax}>
    <div className="ch-root">
      <BubbleReactions api={api} m={msg} act={{ reacts } as unknown as BubbleActions} />
    </div>
  </LazyMotion>
);
const pops = () => animate.mock.calls.filter((c) => JSON.stringify(c[0]).includes('scale(.4)')).length;

/** Task 7 and L5 (motion audit 2026-12-03): reaction badges move only on a real change; who reacted grows from its badge. */
describe('reaction badges', () => {
  it('badges there at first paint never pop, and a re-mounted row pops nothing', () => {
    const { unmount } = render(view([rx('Like'), rx('Love')]));
    expect(pops()).toBe(0);
    unmount();
    render(view([rx('Like'), rx('Love')]));
    expect(pops()).toBe(0);
  });

  it('a reaction added after the row drew pops once; a count going up or a reorder does not', () => {
    const { rerender } = render(view([rx('Like')]));
    rerender(view([rx('Like'), rx('Love')]));
    expect(pops()).toBe(1);
    rerender(view([rx('Like', 2), rx('Love')]));
    rerender(view([rx('Love'), rx('Like', 2)]));
    expect(pops()).toBe(1);
  });

  it('who reacted opens as a popover growing from its badge', () => {
    render(view([rx('Like', 2)]));
    act(() => void fireEvent.click(screen.getByRole('button', { name: /Show who reacted/ })));
    const card = screen.getByRole('dialog');
    expect(card.style.transformOrigin).toMatch(/px .*px/);
  });
});
