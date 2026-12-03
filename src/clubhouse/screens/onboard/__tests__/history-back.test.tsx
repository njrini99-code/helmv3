import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EMPTY_DRAFT, onEntry, useFlow, useFlowHold, type FlowState } from '../flow';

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

  it('waits while a write is in flight, as the Back link does (Codex review, #2679)', async () => {
    const { result, rerender } = renderHook(({ busy }: { busy: boolean }) => {
      useFlowHold(busy);
      return useFlow('intro', {}, false);
    }, { initialProps: { busy: false } });
    act(() => result.current.next({ intent: 'code' }));
    act(() => result.current.next({ kind: 'staff', code: 'S4VN8QRT', teamName: 'Varsity Golf' }));
    act(() => result.current.next({ first: 'Ana', last: 'Ruiz' }));
    expect(result.current.step).toBe('account');
    // Create account pressed: the write is in flight.
    rerender({ busy: true });
    await popBack();
    expect(result.current.step).toBe('account');
    act(() => result.current.back());
    expect(result.current.step).toBe('account');
    // It answers: the account exists and the flow moves on from the question that asked.
    rerender({ busy: false });
    act(() => result.current.next({ accountMade: true, email: 'ana@school.test' }, 'staffdone'));
    expect(result.current.step).toBe('staffdone');
  });

  it('after a reload, numbers new entries past the one the page reloaded on, so Back still steps back (Codex review, #2679)', async () => {
    // The page reloaded on the second question's entry, with its draft.
    window.history.pushState({ chOx: 1 }, '', '/golf/signup');
    window.history.pushState({ chOx: 2 }, '', '/golf/signup');
    sessionStorage.setItem('ch.onboard.v1', JSON.stringify({ d: { intent: 'code', kind: 'roster', code: 'K7PQX4MN', teamName: 'Varsity Golf' }, hist: ['intro', 'code', 'name'] }));
    const { result } = renderHook(() => useFlow('intro', {}));
    await waitFor(() => expect(result.current.step).toBe('name'));
    act(() => result.current.next({ first: 'Theo', last: 'Marchetti' }));
    expect(result.current.step).toBe('grad');
    expect((window.history.state as { chOx: number }).chOx).toBe(3);
    await popBack();
    await waitFor(() => expect(result.current.step).toBe('name'));
  });

  // Sign-up's end. Before 2026-11-29 the question entries outlived the questions: the hand-off to the dashboard pushed
  // past them, so Back from the dashboard stepped through a fresh copy of sign-up for every question answered.
  const chOx = () => (window.history.state as { chOx?: number } | null)?.chOx ?? 0;
  const toAccount = (kind: 'roster' | 'staff') => {
    const { result } = renderHook(() => useFlow('intro', {}, false));
    act(() => result.current.next({ intent: 'code' }));
    act(() => result.current.next({ kind, code: kind === 'staff' ? 'S4VN8QRT' : 'K7PQX4MN', teamName: 'Varsity Golf' }));
    act(() => result.current.next({ first: 'Ana', last: 'Ruiz' }));
    if (kind === 'roster') act(() => result.current.next({ grad: 2027 }));
    expect(result.current.step).toBe('account');
    return result;
  };

  it('leaving for good takes the question entries back off, to the entry sign-up arrived on', async () => {
    const result = toAccount('roster');
    expect(chOx()).toBe(4);
    await act(async () => {
      await result.current.leave();
    });
    // The page is back on its own entry, which the next page replaces: nothing of sign-up is left behind it.
    expect(chOx()).toBe(0);
    expect(window.location.pathname).toBe('/golf/signup');
    // Back is no longer the questions': the flow stays where it was, and the Back link does nothing.
    act(() => result.current.back());
    expect(result.current.step).toBe('account');
  });

  it('a finished screen closes the questions: their entries come off, and Back from it leaves sign-up', async () => {
    const result = toAccount('staff');
    expect(chOx()).toBe(3);
    act(() => result.current.next({ accountMade: true, email: 'ana@school.test' }, 'staffdone'));
    expect(result.current.step).toBe('staffdone');
    // The finished screen pushes no entry of its own, and the three behind it come off.
    await waitFor(() => expect(chOx()).toBe(0));
    const at = window.history.length;
    await popBack();
    // Nothing is pushed back on: the browser leaves sign-up.
    expect(window.history.length).toBe(at);
    expect(result.current.step).toBe('staffdone');
  });

  it('a request sent is never reopened by Back: its form is behind the finished screen', async () => {
    const { result } = renderHook(() => useFlow('intro', {}, false));
    act(() => result.current.next({ intent: 'request' }));
    const asked = chOx();
    expect(asked).toBeGreaterThan(0);
    act(() => result.current.next(undefined, 'sent'));
    expect(result.current.step).toBe('sent');
    await waitFor(() => expect(chOx()).toBe(0));
    await popBack();
    expect(result.current.step).toBe('sent');
  });

  it('after a reload, leaving takes off only the entries this page pushed, never the ones before the reload', async () => {
    window.history.pushState({ chOx: 1 }, '', '/golf/signup');
    window.history.pushState({ chOx: 2 }, '', '/golf/signup');
    sessionStorage.setItem('ch.onboard.v1', JSON.stringify({ d: { intent: 'code', kind: 'roster', code: 'K7PQX4MN', teamName: 'Varsity Golf' }, hist: ['intro', 'code', 'name'] }));
    const { result } = renderHook(() => useFlow('intro', {}));
    await waitFor(() => expect(result.current.step).toBe('name'));
    act(() => result.current.next({ first: 'Theo', last: 'Marchetti' }));
    expect(chOx()).toBe(3);
    await act(async () => {
      await result.current.leave();
    });
    // Stepping onto an entry from before the reload would load that page again, so the page stops on the one it reloaded on.
    expect(chOx()).toBe(2);
  });

  it('the whole way, home page to dashboard: Back from the dashboard goes to the page before sign-up', async () => {
    // The home page, then Sign up.
    window.history.replaceState(null, '', '/');
    window.history.pushState(null, '', '/golf/signup');
    const signup = toAccount('roster');
    // Create account: sign-up leaves for /golf/player in its own place (router.replace).
    await act(async () => {
      await signup.current.leave();
    });
    window.history.replaceState(null, '', '/golf/player');
    const after = { intent: 'code' as const, kind: 'roster' as const, code: 'K7PQX4MN', teamName: 'Varsity Golf', first: 'Ana', last: 'Ruiz', grad: 2027, accountMade: true, email: 'ana@school.test' };
    const { result: player } = renderHook(() => useFlow('game', after, false));
    act(() => player.current.next({ hcp: 4.2, city: 'Austin', state: 'TX' }));
    expect(player.current.step).toBe('photo');
    expect(chOx()).toBe(1);
    act(() => player.current.next({ joinedTeam: true }, 'done'));
    expect(player.current.step).toBe('done');
    await waitFor(() => expect(chOx()).toBe(0));
    // Go to your dashboard: the hand-off replaces the finished page.
    await act(async () => {
      await player.current.leave();
    });
    window.history.replaceState(null, '', '/golf/dashboard');
    await popBack();
    expect(window.location.pathname).toBe('/');
  });

  // A reload keeps the browser's entries but not the page that wrote them: Back or Forward onto an entry from before it
  // loads the page again on that entry. Each `load` here is that new page (the one before it unmounted), as the browser
  // makes it; before 2026-12-02 every one opened on the draft's latest question, so Back after a reload stayed put.
  const load = () => renderHook(() => useFlow('intro', {}));
  const traverse = (by: number) =>
    act(
      () =>
        new Promise<void>((r) => {
          window.addEventListener('popstate', () => r(), { once: true });
          window.history.go(by);
        }),
    );

  it('after a reload, each Back opens the question the entry behind was on, back to the first (2026-12-02)', async () => {
    const first = load();
    act(() => first.result.current.next({ intent: 'code' }));
    act(() => first.result.current.next({ kind: 'roster', code: 'K7PQX4MN', teamName: 'Varsity Golf' }));
    act(() => first.result.current.next({ first: 'Theo', last: 'Marchetti' }));
    expect(first.result.current.step).toBe('grad');
    // Reload on "When do you graduate?": the page comes back on the same question.
    first.unmount();
    const reloaded = load();
    await waitFor(() => expect(reloaded.result.current.step).toBe('grad'));
    reloaded.unmount();
    for (const step of ['name', 'code', 'intro'] as const) {
      await traverse(-1);
      const page = load();
      await waitFor(() => expect(page.result.current.step).toBe(step));
      page.unmount();
    }
  });

  it('after a reload and a Back, the answers are kept and the next question is numbered past the entry', async () => {
    const first = load();
    act(() => first.result.current.next({ intent: 'code' }));
    act(() => first.result.current.next({ kind: 'roster', code: 'K7PQX4MN', teamName: 'Varsity Golf' }));
    act(() => first.result.current.next({ first: 'Theo', last: 'Marchetti' }));
    first.unmount();
    await traverse(-1);
    const page = load();
    await waitFor(() => expect(page.result.current.step).toBe('name'));
    expect(page.result.current.d.first).toBe('Theo');
    act(() => page.result.current.next());
    expect(page.result.current.step).toBe('grad');
    expect(chOx()).toBe(3);
    await popBack();
    await waitFor(() => expect(page.result.current.step).toBe('name'));
    page.unmount();
  });

  it('a fresh start on an entry from before a reload numbers past it, so its first Back steps back (2026-12-02)', async () => {
    // The draft could not be kept (storage blocked, or it was from another sign-up): the page starts over on the entry.
    window.history.pushState({ chOx: 2 }, '', '/golf/signup');
    const { result } = renderHook(() => useFlow('intro', {}, false));
    act(() => result.current.next({ intent: 'code' }));
    expect(chOx()).toBe(3);
    await popBack();
    await waitFor(() => expect(result.current.step).toBe('intro'));
  });

  it('a page loaded onto an entry opens only a question on the draft’s own way back, never one across the account', () => {
    const s: FlowState = { d: { ...EMPTY_DRAFT, intent: 'code', kind: 'roster', accountMade: true }, hist: ['intro', 'code', 'name', 'grad', 'account', 'game', 'photo'], dir: 'fwd', n: 0 };
    expect(onEntry(s, ['intro', 'code', 'name', 'grad', 'account', 'game']).hist).toEqual(s.hist.slice(0, 6));
    // Behind the account: the page stays after it.
    expect(onEntry(s, ['intro', 'code', 'name']).hist).toEqual(s.hist);
    // Another way through sign-up, the question the page is on, one ahead of it, or nothing this flow wrote: the draft's place.
    expect(onEntry(s, ['intro', 'request']).hist).toEqual(s.hist);
    expect(onEntry(s, s.hist).hist).toEqual(s.hist);
    expect(onEntry(s, [...s.hist, 'done']).hist).toEqual(s.hist);
    expect(onEntry(s, undefined).hist).toEqual(s.hist);
    expect(onEntry(s, 'game').hist).toEqual(s.hist);
  });
});
