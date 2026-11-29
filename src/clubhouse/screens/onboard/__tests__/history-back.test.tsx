import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useFlow } from '../flow';

/**
 * The browser's Back, and the phone's back swipe, step sign-up back one question, as the Back link does. Before
 * 2026-11-29 every question shared the page's one history entry, so Back left sign-up with the answers behind it.
 */

const popBack = async () => {
  await act(async () => {
    window.history.back();
    await new Promise((r) => setTimeout(r, 30));
  });
};

beforeEach(() => {
  sessionStorage.clear();
  window.history.replaceState(null, '', '/golf/signup');
});
afterEach(() => sessionStorage.clear());

describe('sign-up and the browser’s Back', () => {
  it('each question forward adds a history entry, and the browser’s Back steps one question', async () => {
    const before = window.history.length;
    const { result } = renderHook(() => useFlow('intro', {}, false));
    act(() => result.current.next({ intent: 'code' }));
    act(() => result.current.next({ kind: 'roster', code: 'K7PQX4MN', teamName: 'Varsity Golf' }));
    expect(result.current.step).toBe('name');
    expect(window.history.length).toBe(before + 2);
    expect(window.location.pathname).toBe('/golf/signup');

    await popBack();
    await waitFor(() => expect(result.current.step).toBe('code'));
    await popBack();
    await waitFor(() => expect(result.current.step).toBe('intro'));
  });

  it('the Back link goes through history while the flow has entries, so the two agree', async () => {
    const { result } = renderHook(() => useFlow('intro', {}, false));
    act(() => result.current.next({ intent: 'code' }));
    act(() => result.current.back());
    await waitFor(() => expect(result.current.step).toBe('intro'));
    // The entry the question pushed is gone: one more Back leaves the flow's entries, it does not replay a question.
    expect((window.history.state as { chOx?: number } | null)?.chOx ?? 0).toBe(0);
  });

  it('never steps back across the account: the page stays on the question', async () => {
    const { result } = renderHook(() => useFlow('intro', {}, false));
    act(() => result.current.next({ intent: 'code' }));
    act(() => result.current.next({ kind: 'roster', code: 'K7PQX4MN', teamName: 'Varsity Golf' }));
    act(() => result.current.next({ first: 'Theo', last: 'Marchetti' }));
    act(() => result.current.next({ grad: 2027 }));
    act(() => result.current.next({ accountMade: true, email: 'theo@school.test' }));
    expect(result.current.step).toBe('game');
    await popBack();
    await new Promise((r) => setTimeout(r, 30));
    expect(result.current.step).toBe('game');
  });
});
