/**
 * MO-15 (owner pick, 2026-12-03). Under Reduce Motion a swap crossfades over the quick beat (180 ms on ease-out) instead of
 * swapping at once, as everything that travels does (MOTION-AND-VISUAL 3.11); with Animations off it still swaps at once,
 * and with motion on a slide still moves 12 px the way it was paged. `glideAfter` glides the sections under the frame's
 * section, not only its own siblings, when a page changes the frame's height.
 */
import { cleanup, render } from '@testing-library/react';
import { LazyMotion, domMax } from 'motion/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const prefs = vi.hoisted(() => ({ showAnimations: true }));
vi.mock('@/hooks/golf/use-appearance-preferences', () => ({ useAppearancePreferences: () => ({ showAnimations: prefs.showAnimations, updatePreferences: vi.fn() }) }));

import { CH_EASE_OUT } from '../../lib/motion';
import { Swap, swapVariants } from '../Swap';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Swap under each motion setting (MO-15)', () => {
  it('Reduce Motion: the copies crossfade over 180 ms on ease-out, opacity only', () => {
    const v = swapVariants('fade', 'slide');
    expect(v.enter).toEqual({ opacity: 0 });
    expect(v.shown).toEqual({ opacity: 1, transition: { duration: 0.18, ease: CH_EASE_OUT } });
    expect(v.leave).toEqual({ opacity: 0, transition: { duration: 0.18, ease: CH_EASE_OUT } });
    expect(JSON.stringify(v)).not.toMatch(/transform/);
  });

  it('Animations off: at once', () => {
    const v = swapVariants('off', 'slide');
    expect(v.shown).toMatchObject({ transition: { duration: 0 } });
    expect(v.leave).toMatchObject({ transition: { duration: 0 } });
  });

  it('motion on: a slide leaves 12 px the other way over the quick beat and arrives from 12 px on the side tapped', () => {
    const v = swapVariants('full', 'slide') as { enter: (d: 1 | -1) => Record<string, unknown>; leave: (d: 1 | -1) => Record<string, unknown> };
    expect(v.enter(1)).toMatchObject({ opacity: 0, transform: 'translate(12px, 0px)' });
    expect(v.enter(-1)).toMatchObject({ transform: 'translate(-12px, 0px)' });
    expect(v.leave(1)).toMatchObject({ opacity: 0, transform: 'translate(-12px, 0px)', transition: { duration: 0.18 } });
  });
});

describe('the sections under a card glide when a page changes its height (MO-15 glideAfter)', () => {
  let heights: Record<string, number>;
  let glides: Array<{ el: Element; keyframes: Keyframe[]; options: KeyframeAnimationOptions }>;
  beforeEach(() => {
    prefs.showAnimations = true;
    heights = { r1: 400, r2: 320 };
    glides = [];
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({ matches: false, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn() }) as unknown as MediaQueryList);
    HTMLElement.prototype.animate = vi.fn(function (this: HTMLElement, keyframes: Keyframe[], options: KeyframeAnimationOptions) {
      glides.push({ el: this, keyframes, options });
      return { cancel: vi.fn(), finished: Promise.resolve(), play: vi.fn(), pause: vi.fn() } as unknown as Animation;
    }) as unknown as HTMLElement['animate'];
  });

  function page(k: 'r1' | 'r2') {
    return (
      <LazyMotion features={domMax}>
        <div className="ch-hm-body">
          <section className="ch-hm-sec" id="latest">
            <div className="ch-ph-card">
              <Swap swapKey={k} kind="slide" dir={1} glideAfter=".ch-hm-sec">
                <p>{k}</p>
              </Swap>
            </div>
          </section>
          <section className="ch-hm-sec" id="scoring" />
          <section className="ch-hm-sec" id="game" />
        </div>
      </LazyMotion>
    );
  }

  it('glides the sections below by the change in height, on the base beat, by transform', () => {
    let current: 'r1' | 'r2' = 'r1';
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const h = this.classList.contains('ch-swap') ? heights[current]! : 0;
      return { top: 0, left: 0, width: 0, height: h, right: 0, bottom: h, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
    });
    const { rerender } = render(page('r1'));
    current = 'r2';
    rerender(page('r2'));
    const moved = glides.filter((g) => g.el.id === 'scoring' || g.el.id === 'game');
    expect(moved.map((g) => g.el.id)).toEqual(['scoring', 'game']);
    for (const g of moved) {
      expect(g.keyframes).toEqual([{ transform: 'translateY(80px)' }, { transform: 'translateY(0)' }]);
      expect(g.options.duration).toBe(260);
    }
    // The section holding the card does not move itself.
    expect(glides.some((g) => g.el.id === 'latest')).toBe(false);
  });

  it('with Animations off nothing glides', () => {
    prefs.showAnimations = false;
    let current: 'r1' | 'r2' = 'r1';
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const h = this.classList.contains('ch-swap') ? heights[current]! : 0;
      return { top: 0, left: 0, width: 0, height: h, right: 0, bottom: h, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
    });
    const { rerender } = render(page('r1'));
    current = 'r2';
    rerender(page('r2'));
    expect(glides.filter((g) => g.el.id === 'scoring' || g.el.id === 'game')).toHaveLength(0);
  });
});
