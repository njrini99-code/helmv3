import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const refresh = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh, replace: vi.fn() }) }));

import { HOME_STALE_AFTER_MS, resetHomeRefreshGuard, useHomeDayRollover } from '../use-day-rollover';

/**
 * HOME-4 (owner pick A, 3 Dec 2026): Home back in view after ten minutes or more out of it reads itself again once, in
 * place; a quick app switch never does, and neither does a return offline. The threshold is one named constant.
 */
let hidden = false;
const setVisible = (v: boolean) => {
  hidden = !v;
  document.dispatchEvent(new Event('visibilitychange'));
};
const clock = { tz: 'America/New_York', day: '2026-12-03' };

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-03T14:00:00.000Z'));
  hidden = false;
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (hidden ? 'hidden' : 'visible') });
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
  refresh.mockClear();
  resetHomeRefreshGuard();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('Home reads itself again after a long absence (HOME-4)', () => {
  it('the threshold is ten minutes, in one constant', () => {
    expect(HOME_STALE_AFTER_MS).toBe(600_000);
  });

  it('back after ten minutes or more: one refresh', () => {
    renderHook(() => useHomeDayRollover(clock, false, { staleAfterMs: HOME_STALE_AFTER_MS }));
    setVisible(false);
    vi.advanceTimersByTime(HOME_STALE_AFTER_MS);
    setVisible(true);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('a quick app switch: nothing', () => {
    renderHook(() => useHomeDayRollover(clock, false, { staleAfterMs: HOME_STALE_AFTER_MS }));
    setVisible(false);
    vi.advanceTimersByTime(HOME_STALE_AFTER_MS - 60_000);
    setVisible(true);
    expect(refresh).not.toHaveBeenCalled();
  });

  it('offline, or without the option (Roster, Classes), or a frozen clock: nothing', () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });
    const a = renderHook(() => useHomeDayRollover(clock, false, { staleAfterMs: HOME_STALE_AFTER_MS }));
    setVisible(false);
    vi.advanceTimersByTime(HOME_STALE_AFTER_MS * 2);
    setVisible(true);
    expect(refresh).not.toHaveBeenCalled();
    a.unmount();
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
    const b = renderHook(() => useHomeDayRollover(clock, false));
    setVisible(false);
    vi.advanceTimersByTime(HOME_STALE_AFTER_MS * 2);
    setVisible(true);
    expect(refresh).not.toHaveBeenCalled();
    b.unmount();
    renderHook(() => useHomeDayRollover(clock, true, { staleAfterMs: HOME_STALE_AFTER_MS }));
    setVisible(false);
    vi.advanceTimersByTime(HOME_STALE_AFTER_MS * 2);
    setVisible(true);
    expect(refresh).not.toHaveBeenCalled();
  });

  it('a return on a new day reads once, not twice (the day’s turn already asked)', () => {
    renderHook(() => useHomeDayRollover(clock, false, { staleAfterMs: HOME_STALE_AFTER_MS }));
    setVisible(false);
    // Hidden overnight: past the team's midnight and well past the threshold. Timers don't run in the background.
    vi.setSystemTime(new Date('2026-12-04T12:40:00.000Z'));
    setVisible(true);
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
