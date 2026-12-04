import { describe, expect, it } from 'vitest';
import { SWIPE_ACTION_PX, SWIPE_ACTION_WIDE_PX, swipeArmed, swipeLanding, swipeOffset, swipeShape } from '../swipe-row';

/**
 * ROS-2 (Roster's rows): a row that only opens. Its sides hold several actions side by side and open to all of them; letting
 * go never runs one, however far or fast the throw, so a pick is always a tap. The full-swipe rules (Messages) stay as they
 * were: swipe-row.test.ts runs them unedited.
 */
const W = 390;
const sides = { leading: true, trailing: true };
const open = swipeShape({ leading: 1, trailing: 2 }, SWIPE_ACTION_WIDE_PX, false);

describe('30191 swipe-row · a row with no full swipe (ROS-2)', () => {
  it('opens each side to its actions side by side, 84 each', () => {
    expect(SWIPE_ACTION_WIDE_PX).toBe(84);
    expect(open).toEqual({ full: false, each: 84, leading: 84, trailing: 168 });
  });

  it('follows the finger to the actions, then gives (the rubber band), never to the full mark', () => {
    expect(swipeOffset(60, W, sides, open)).toBe(60);
    expect(swipeOffset(-150, W, sides, open)).toBe(-150);
    const far = swipeOffset(-400, W, sides, open);
    expect(far).toBeLessThan(-168);
    expect(far).toBeGreaterThan(-400);
  });

  it('marks its threshold where the side’s actions show whole, not at the full mark', () => {
    expect(swipeArmed(83, W, open)).toBe(false);
    expect(swipeArmed(84, W, open)).toBe(true);
    expect(swipeArmed(-167, W, open)).toBe(false);
    expect(swipeArmed(-168, W, open)).toBe(true);
    expect(swipeArmed(0, W, open)).toBe(false);
  });

  it('a release never runs an action: a long fast throw rests open on the side’s actions', () => {
    expect(swipeLanding(-300, -3, W, open)).toEqual({ kind: 'open', side: 'trailing', offset: -168 });
    expect(swipeLanding(200, 2, W, open)).toEqual({ kind: 'open', side: 'leading', offset: 84 });
  });

  it('shuts short of half an action, and on a throw back toward closed', () => {
    expect(swipeLanding(-30, 0, W, open)).toEqual({ kind: 'closed' });
    expect(swipeLanding(-120, 1, W, open)).toEqual({ kind: 'closed' });
  });

  it('leaves the full-swipe default as it was', () => {
    expect(swipeShape({ leading: 1, trailing: 1 }, SWIPE_ACTION_PX, true)).toEqual({ full: true, each: 74, leading: 74, trailing: 74 });
    expect(swipeLanding(-300, -3, W)).toEqual({ kind: 'full', side: 'trailing' });
  });
});
