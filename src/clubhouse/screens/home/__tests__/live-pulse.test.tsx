// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LaneChange } from '../../../live/use-live-rounds';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => '/golf/dashboard' }));
vi.mock('../../../lib/haptics', () => ({ haptic: vi.fn() }));
vi.mock('../../../lib/track', () => ({ chReport: vi.fn(), chTrail: vi.fn(), chTagSession: vi.fn() }));
const feed = vi.hoisted(() => ({ changes: new Map() as ReadonlyMap<string, LaneChange> }));
vi.mock('../../../live/use-live-rounds', async (orig) => {
  const real = await orig<typeof import('../../../live/use-live-rounds')>();
  return { ...real, useLiveRounds: (o: Parameters<typeof real.useLiveRounds>[0]) => ({ ...real.useLiveRounds(o), changes: feed.changes }) };
});

import '../../../__tests__/dialog-polyfill';
import { PREVIEW_LIVE, PREVIEW_LIVE_NOW } from '../../../preview/fixtures-live';
import { LiveNowCard, updatedWords } from '../LiveNowCard';

afterEach(() => {
  cleanup();
  feed.changes = new Map();
});

/**
 * W6 (motion audit 2026-12-03; `.claude/rules/clubhouse.md`, "Earned change"): Home's live dot pulses 2 to 3 times when a new
 * score posts, then rests (`.ch-pulse`, which stops by itself and is still under Reduce Motion), never on first paint or on a poll
 * that brought nothing; and the card always says how fresh it is, in words that change once a minute.
 */
const change = (n: number): LaneChange => ({ n, holes: [7], wash: null, late: false });
const ui = () => <LiveNowCard initial={PREVIEW_LIVE} phone frozen now={PREVIEW_LIVE_NOW} />;
const dot = (c: HTMLElement) => c.querySelector('.ch-lv-card__head .ch-lv-dot')!;

describe('W6: the live dot pulses for a new score, then rests', () => {
  it('first paint: the dot is still', () => {
    const { container } = render(ui());
    expect(dot(container).className).toBe('ch-lv-dot');
  });

  it('a new score pulses it once (a fresh element, so the next score pulses again); a poll with nothing new does not', () => {
    const { container, rerender } = render(ui());
    feed.changes = new Map([['r1', change(1)]]);
    rerender(ui());
    const first = dot(container);
    expect(first.className).toBe('ch-lv-dot ch-pulse');
    // The next poll brought nothing: the map empties, and the pulse is not restarted.
    feed.changes = new Map();
    rerender(ui());
    expect(dot(container)).toBe(first);
    // Another score: a new element, so the animation runs again.
    feed.changes = new Map([['r2', change(2)]]);
    rerender(ui());
    expect(dot(container)).not.toBe(first);
    expect(dot(container).className).toBe('ch-lv-dot ch-pulse');
  });
});

describe('W6: how fresh the card is, always in words', () => {
  it('says when the newest lane was last heard', () => {
    const { container } = render(ui());
    expect(container.querySelector('.ch-lv-card__head .ch-lv-sub')!.textContent).toMatch(/^Updated (just now|\d+ min ago|\d+ h ago)$/);
  });

  it('counts in minutes, never seconds', () => {
    expect(updatedWords(12_000)).toBe('Updated just now');
    expect(updatedWords(4 * 60_000 + 30_000)).toBe('Updated 4 min ago');
    expect(updatedWords(125 * 60_000)).toBe('Updated 2 h ago');
  });
});
