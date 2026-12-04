import { cleanup, render } from '@testing-library/react';
import { LazyMotion, domMax } from 'motion/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CH_DUR, CH_EASE_OUT } from '../../lib/motion';

/**
 * MO-8 (owner, 3 Dec 2026): under Reduce Motion an in-frame swap follows the written rule (3.11, DESIGN_LANGUAGE §3:
 * "crossfades become opacity only over CH_FADE_MS"): a 180 ms crossfade on ease-out with nothing rising or sliding and
 * nothing below gliding. Animations off swaps at once. Motion on keeps the settle and the slide.
 */
const mode = vi.hoisted(() => ({ now: 'full' as 'full' | 'fade' | 'off' }));
vi.mock('../../lib/reduced-motion', async (orig) => ({
  ...(await orig<typeof import('../../lib/reduced-motion')>()),
  useChMotionMode: () => mode.now,
  useChReducedMotion: () => mode.now !== 'full',
}));

const { Swap, swapVariants } = await import('../Swap');

afterEach(() => {
  cleanup();
  mode.now = 'full';
  delete (Element.prototype as unknown as { animate?: unknown }).animate;
});

type V = Record<'enter' | 'shown' | 'leave', { opacity: number; transform?: string; transition?: { duration?: number; ease?: readonly number[] } }>;

describe('Swap variants by motion mode', () => {
  it('motion on: the settle rises 6 px in and leaves over the quick beat on ease-out', () => {
    const v = swapVariants('full', 'settle') as unknown as V;
    expect(v.enter).toEqual({ opacity: 0, transform: 'translate(0px, 6px)' });
    expect(v.shown.transform).toBe('translate(0px, 0px)');
    expect(v.leave.transition).toEqual({ duration: CH_DUR.quick, ease: CH_EASE_OUT });
  });

  it('Reduce Motion: opacity only, 180 ms on ease-out, both ways, for a settle and a slide alike', () => {
    for (const kind of ['settle', 'slide'] as const) {
      const v = swapVariants('fade', kind) as unknown as V;
      expect(v.enter).toEqual({ opacity: 0 });
      expect(v.shown).toEqual({ opacity: 1, transition: { duration: 0.18, ease: CH_EASE_OUT } });
      expect(v.leave).toEqual({ opacity: 0, transition: { duration: 0.18, ease: CH_EASE_OUT } });
      expect(JSON.stringify(v)).not.toMatch(/transform/);
    }
  });

  it('Animations off: at once', () => {
    const v = swapVariants('off', 'settle') as unknown as V;
    expect(v.shown.transition?.duration).toBe(0);
    expect(v.leave.transition?.duration).toBe(0);
  });
});

describe('Swap under Reduce Motion moves nothing below it', () => {
  /** Swaps 'a' for 'b' while the frame grows from 40 to 80 px, and returns the elements that were animated. */
  function swapTaller(): { animated: Element[]; below: Element } {
    const animated: Element[] = [];
    (Element.prototype as unknown as { animate: unknown }).animate = function (this: Element) {
      animated.push(this);
      return { cancel: () => {}, finished: Promise.resolve(), onfinish: null } as unknown as Animation;
    };
    let h = 40;
    const rect = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      return { height: this.classList.contains('ch-swap') ? h : 0, width: 0, top: 0, left: 0, right: 0, bottom: 0, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
    });
    const view = (k: string) => (
      <LazyMotion features={domMax}>
        <div>
          <Swap swapKey={k}>
            <p>{k}</p>
          </Swap>
          <p className="below">below</p>
        </div>
      </LazyMotion>
    );
    const { rerender, container } = render(view('a'));
    h = 80;
    rerender(view('b'));
    rect.mockRestore();
    return { animated, below: container.querySelector('.below')! };
  }

  it('motion on: what sits below glides to its new place', () => {
    const { animated, below } = swapTaller();
    expect(animated).toContain(below);
  });

  it('Reduce Motion and Animations off: it does not', () => {
    for (const m of ['fade', 'off'] as const) {
      mode.now = m;
      const { animated, below } = swapTaller();
      expect(animated).not.toContain(below);
      cleanup();
    }
  });
});
