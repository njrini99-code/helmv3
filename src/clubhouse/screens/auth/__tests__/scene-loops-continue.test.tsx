import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GolfScene } from '../GolfScene';

/**
 * Each screen draws its own course (sign in, then the welcome), and the new scene's loops started from their first
 * frame: the birds back at the left edge, the clouds back where they began, at the step from sign in. A later scene
 * sets its loops to the first scene's clock.
 */
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  delete (Element.prototype as { getAnimations?: unknown }).getAnimations;
});

describe("the sky carries on from one screen’s course to the next", () => {
  it("sets a later scene’s endless loops to the first scene’s age, and leaves its one-off entrance alone", () => {
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
    const loop = { currentTime: 0 as number | null, effect: { getComputedTiming: () => ({ iterations: Infinity }) } };
    const once = { currentTime: 0 as number | null, effect: { getComputedTiming: () => ({ iterations: 1 }) } };
    Object.defineProperty(Element.prototype, 'getAnimations', { value: () => [loop, once], configurable: true });
    render(<GolfScene hour={9} />);
    expect(loop.currentTime).toBe(0);
    cleanup();
    now.mockReturnValue(31000);
    render(<GolfScene hour={9} />);
    expect(loop.currentTime).toBe(30000);
    expect(once.currentTime).toBe(0);
  });
});
