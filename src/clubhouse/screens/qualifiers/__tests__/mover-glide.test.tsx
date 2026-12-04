import { render } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const motion = vi.hoisted(() => ({ mode: 'full' as 'full' | 'fade' | 'off' }));
vi.mock('../../../lib/reduced-motion', () => ({ useChMotionMode: () => motion.mode, useChReducedMotion: () => motion.mode !== 'full' }));

import { CH_DUR_MS, CH_EASE_IOS_CSS } from '../../../lib/motion';
import { useMoverGlide, useRankMovers } from '../rank-slide';

/** W7 (motion audit 2026-12-03) for the tournaments field: only the rows a re-read moved slide, from their old place. */
const animate = vi.fn(function (this: HTMLElement, ..._args: unknown[]) {
  return { cancel: vi.fn() } as unknown as Animation;
});
const ROW = 48;

beforeEach(() => {
  motion.mode = 'full';
  animate.mockClear();
  Object.assign(HTMLElement.prototype, { animate, getAnimations: () => [] });
  // jsdom lays nothing out: a row's place is its index in the list.
  Object.defineProperty(HTMLElement.prototype, 'offsetTop', {
    configurable: true,
    get(this: HTMLElement) {
      return this.parentElement ? [...this.parentElement.children].indexOf(this) * ROW : 0;
    },
  });
});
afterEach(() => {
  delete (HTMLElement.prototype as Partial<HTMLElement>).animate;
  delete (HTMLElement.prototype as Partial<HTMLElement>).getAnimations;
  delete (HTMLElement.prototype as { offsetTop?: number }).offsetTop;
});

function Board({ order }: { order: string[] }) {
  const list = useRef<HTMLOListElement>(null);
  const moved = useRankMovers(order);
  useMoverGlide(list, order, moved);
  return (
    <ol ref={list}>
      {order.map((id) => (
        <li key={id} data-rank-id={id}>
          {id}
        </li>
      ))}
    </ol>
  );
}

const slid = () => animate.mock.calls.map((c, i) => [(animate.mock.contexts[i] as HTMLElement).dataset.rankId, c[0], c[1]]);

describe('useMoverGlide', () => {
  it('first paint moves nothing', () => {
    render(<Board order={['a', 'b', 'c']} />);
    expect(animate).not.toHaveBeenCalled();
  });

  it('a climber slides up from its old place over the base beat on the iOS curve; the rows it passed hold still', () => {
    const { rerender } = render(<Board order={['a', 'b', 'c']} />);
    rerender(<Board order={['c', 'a', 'b']} />);
    expect(slid()).toEqual([['c', [{ transform: `translateY(${2 * ROW}px)` }, { transform: 'none' }], { duration: CH_DUR_MS.base, easing: CH_EASE_IOS_CSS }]]);
  });

  it('Reduce Motion and Animations off: the rows take their places at once', () => {
    for (const mode of ['fade', 'off'] as const) {
      motion.mode = mode;
      const { rerender, unmount } = render(<Board order={['a', 'b', 'c']} />);
      rerender(<Board order={['c', 'a', 'b']} />);
      unmount();
    }
    expect(animate).not.toHaveBeenCalled();
  });
});
