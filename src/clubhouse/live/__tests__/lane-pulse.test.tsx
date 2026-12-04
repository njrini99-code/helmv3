// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => '/golf/dashboard' }));
vi.mock('../../lib/haptics', () => ({ haptic: vi.fn() }));
vi.mock('../../lib/track', () => ({ chReport: vi.fn(), chTrail: vi.fn(), chTagSession: vi.fn() }));

import { PlayerLane } from '../PlayerLane';
import { PREVIEW_LIVE, PREVIEW_LIVE_NOW } from '../../preview/fixtures-live';
import { updatedAgo, type LiveLane } from '../model';
import type { LaneChange } from '../use-live-rounds';

afterEach(cleanup);

/**
 * W6 (motion audit 2026-12-03): a lane beats its player's disc twice when a new score posts after mount, then rests
 * (`.ch-pulse`, which stops by itself and does nothing under Reduce Motion), and an on-course lane always says how long since
 * it was heard, beside its thru column.
 */
const sofia = PREVIEW_LIVE.lanes.find((l) => l.name === 'Sofia Reyes')!;
const change = (n: number): LaneChange => ({ n, holes: [11], wash: null, late: false });
const lane = (over: Partial<Parameters<typeof PlayerLane>[0]> = {}, l: LiveLane = sofia) => (
  <ul>
    <PlayerLane lane={l} density="compact" now={PREVIEW_LIVE_NOW} hours="12" reduced={false} {...over} />
  </ul>
);
const disc = (c: HTMLElement) => c.querySelector('.ch-lv-disc')!;

describe('W6: the lane beats for a new score, then rests', () => {
  it('first paint is still, even with a change in hand', () => {
    const { container } = render(lane({ change: change(3) }));
    expect(disc(container).className).toBe('ch-lv-disc');
  });

  it('a new score beats it twice; a poll with nothing new does not restart it; the next score beats again', () => {
    const { container, rerender } = render(lane());
    rerender(lane({ change: change(1) }));
    const first = disc(container);
    expect(first.className).toBe('ch-lv-disc ch-pulse ch-pulse--twice');
    rerender(lane());
    expect(disc(container).className).toBe('ch-lv-disc');
    rerender(lane({ change: change(2) }));
    expect(disc(container)).not.toBe(first);
    expect(disc(container).className).toBe('ch-lv-disc ch-pulse ch-pulse--twice');
  });
});

describe('W6: how fresh each lane is', () => {
  it('an on-course lane says where the player is and when it was heard, beside "thru N"', () => {
    const { container } = render(lane());
    expect(container.querySelector('.ch-lv-thru')!.textContent).toMatch(/^thru \d+$/);
    expect(container.querySelector('.ch-lv-sub')!.textContent).toMatch(/^Qualifier · R2 · 12 · Par 3 · updated (just now|\d+ min ago)$/);
  });

  it('says nothing about the clock before it is known (server and first client paint agree)', () => {
    const { container } = render(lane({ now: null }));
    expect(container.querySelector('.ch-lv-sub')!.textContent).toBe('Qualifier · R2 · 12 · Par 3');
  });

  it('counts in minutes, never seconds', () => {
    expect(updatedAgo(40_000)).toBe('updated just now');
    expect(updatedAgo(3 * 60_000 + 59_000)).toBe('updated 3 min ago');
    expect(updatedAgo(61 * 60_000)).toBe('updated 1 h ago');
    expect(updatedAgo(-5_000)).toBe('updated just now');
  });
});
