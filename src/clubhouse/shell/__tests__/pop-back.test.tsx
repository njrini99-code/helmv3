/**
 * A tapped Back pops over 0.6 of the push (motion audit 2026-12-03, decision 7; Article IX: an exit is shorter than its
 * entrance), 312 ms on the iOS curve, and every part of one pop shares it so the edges stay together. A released swipe
 * hands the finger's speed to its finish (B2) instead of slowing a fast flick down.
 */
import { describe, expect, it, vi } from 'vitest';
import { CH_POP_BACK_MS } from '../../lib/motion';
import { chPopTiming, chTapTiming } from '../../lib/nav-motion';
import { CH_POP_TWEEN, CH_PUSH_TWEEN, slideUnderlay } from '../phone-chrome';
import { swipeFinish } from '../edge-swipe';

const IOS = 'cubic-bezier(0.32, 0.72, 0, 1)';

describe('the tapped pop', () => {
  it('is 312 ms on the iOS curve, 0.6 of the 520 ms push', () => {
    expect(CH_POP_BACK_MS).toBe(312);
    expect(chPopTiming().timing).toEqual({ duration: 312, easing: IOS });
    expect(chPopTiming().curve.ms).toBe(312);
    expect(chTapTiming().timing.duration).toBe(520);
  });

  it('a pushed screen leaves, and the screen it uncovers comes back, on the pop’s tween; it arrives on the push’s', () => {
    expect(CH_POP_TWEEN).toEqual({ duration: 0.312, ease: [0.32, 0.72, 0, 1] });
    expect(CH_PUSH_TWEEN.duration).toBe(0.52);
  });

  it('the page beneath comes back to rest over the pop and draws back over the push, unless a swipe hands its timing', () => {
    const calls: KeyframeAnimationOptions[] = [];
    const part = () => {
      const el = document.createElement('div');
      el.animate = vi.fn((_k: Keyframe[], o: KeyframeAnimationOptions) => {
        calls.push(o);
        return { cancel: vi.fn(), onfinish: null } as unknown as Animation;
      }) as unknown as HTMLElement['animate'];
      return el;
    };
    slideUnderlay([part()], 0);
    slideUnderlay([part()], 1);
    slideUnderlay([part()], 0, [], { ms: 200, easing: IOS });
    expect(calls.map((c) => c.duration)).toEqual([312, 520, 200]);
    expect(calls.every((c) => c.easing === IOS)).toBe(true);
  });
});

describe('a released swipe keeps the finger’s speed (B2)', () => {
  const W = 390;

  it('without a speed it is the share of 520 ms, as before', () => {
    expect(swipeFinish(1).ms).toBe(520);
    expect(swipeFinish(0.5).ms).toBe(260);
    expect(swipeFinish(0.2).ms).toBe(182);
  });

  it('a flick faster than the curve’s own start shortens the finish so the curve leaves at the finger’s speed', () => {
    // 195 px left at 3 px/ms: 2.25 x 195 / 3 = 146 ms, floored at 182.
    expect(swipeFinish(0.5, { speed: 3, width: W }).ms).toBe(182);
    // 312 px left at 2 px/ms: 2.25 x 312 / 2 = 351 ms, under the share's 416.
    expect(swipeFinish(0.8, { speed: 2, width: W }).ms).toBe(351);
  });

  it('a slow finger, or one moving away, keeps the share’s length: the curve never leaves slower than the finger did', () => {
    expect(swipeFinish(0.8, { speed: 0.5, width: W }).ms).toBe(416);
    expect(swipeFinish(0.8, { speed: -2, width: W }).ms).toBe(416);
    expect(swipeFinish(0.8, { speed: Number.NaN, width: W }).ms).toBe(416);
  });
});
