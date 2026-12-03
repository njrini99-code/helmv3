import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RANK_CHIP_MS, rankMovers, useRankMovers } from '../rank-slide';

afterEach(() => vi.useRealTimers());

/** W7 (motion audit 2026-12-03): a re-read slides only the rows it really moved, and says how far. */
describe('rankMovers', () => {
  it('a climber moves; the rows it passed only step down to make room', () => {
    expect([...rankMovers(['a', 'b', 'c', 'd', 'e'], ['a', 'e', 'b', 'c', 'd'])]).toEqual([['e', 3]]);
  });

  it('a faller moves down by its places', () => {
    expect([...rankMovers(['a', 'b', 'c', 'd'], ['b', 'c', 'a', 'd'])]).toEqual([['a', -2]]);
  });

  it('a swap of two neighbours moves one of them; nothing moves when nothing changed', () => {
    expect(rankMovers(['a', 'b', 'c'], ['b', 'a', 'c']).size).toBe(1);
    expect(rankMovers(['a', 'b'], ['a', 'b']).size).toBe(0);
  });

  it('a row that arrived or left is not a mover', () => {
    expect(rankMovers(['a', 'b', 'c'], ['a', 'x', 'c']).size).toBe(0);
  });
});

describe('useRankMovers', () => {
  it('is empty on first paint, names the movers on the change, and clears after the chip has shown', () => {
    vi.useFakeTimers();
    const { result, rerender } = renderHook(({ order }) => useRankMovers(order), { initialProps: { order: ['a', 'b', 'c'] } });
    expect(result.current.size).toBe(0);
    rerender({ order: ['c', 'a', 'b'] });
    expect([...result.current]).toEqual([['c', 2]]);
    rerender({ order: ['c', 'a', 'b'] });
    expect([...result.current]).toEqual([['c', 2]]);
    act(() => vi.advanceTimersByTime(RANK_CHIP_MS));
    expect(result.current.size).toBe(0);
  });
});
