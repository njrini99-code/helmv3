import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ChMessagesApi } from '../../api/types';
import type { ChMsg } from '../../model';
import { BubbleReceipt } from '../BubbleReceipt';
import { SENDING_AFTER_MS, sendStateItems, sendStateLabel } from '../SendState';
import type { MenuItem } from '../../../../ui/Menu';

/** The menu's rows here are all items, never separators. */
type Item = Extract<MenuItem, { label: string }>;

/**
 * MSG-3 (owner pick, 3 Dec 2026): "Sending…" while a send is unconfirmed; a failed send says so under the bubble and the
 * red mark beside it opens the fixes. MSG-1: a message written with no signal says it is waiting.
 */
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const m = (over: Partial<ChMsg> = {}): ChMsg => ({
  id: 'm1', senderId: 'me', text: 'Bus at 6', at: '2026-12-03T12:00:00Z', mine: true, seen: false, failed: null, edited: false,
  deleted: false, hasAttachments: false, ...over,
});
const api = { viewer: { userId: 'me', role: 'coach' }, retry: vi.fn(), discard: vi.fn(), refetchMsgs: vi.fn(), sendWaiting: vi.fn() } as unknown as ChMessagesApi;
const under = (msg: ChMsg) => render(<BubbleReceipt api={api} m={msg} group={false} carrier={false} />).container;

describe('71302 70702 under the bubble', () => {
  it('Sending… only once a send has been unconfirmed for a second, then nothing is announced', () => {
    vi.useFakeTimers();
    const root = under(m({ pending: true }));
    expect(root.textContent).toBe('');
    act(() => vi.advanceTimersByTime(SENDING_AFTER_MS));
    expect(root.textContent).toBe('Sending…');
    expect(root.querySelector('[role="alert"], [role="status"], [aria-live]')).toBeNull();
  });

  it('waiting for signal says so, quietly', () => {
    const root = under(m({ pending: true, waiting: true }));
    expect(root.textContent).toBe('Waiting for signal · sends when you’re back');
    expect(root.querySelector('[role="alert"]')).toBeNull();
  });

  it('a failed send is an alert, its words only: Not delivered, or Couldn’t confirm it sent', () => {
    under(m({ failed: 'refused' }));
    expect(screen.getByRole('alert').textContent).toBe('Not delivered');
    expect(screen.getByRole('alert').getAttribute('data-ch-code')).toBe('CH-7016');
    cleanup();
    under(m({ failed: 'unknown' }));
    expect(screen.getByRole('alert').textContent).toBe('Couldn’t confirm it sent');
    expect(screen.getByRole('alert').getAttribute('data-ch-code')).toBe('CH-7017');
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('71403 the mark’s menu', () => {
  it('Not delivered: Try again, Delete message', () => {
    const items = sendStateItems(api, m({ failed: 'refused' })) as Item[];
    expect(items.map((i) => i.label)).toEqual(['Try again', 'Delete message']);
    items[0]!.onSelect!();
    expect(api.retry).toHaveBeenCalledWith('m1');
    items[1]!.onSelect!();
    expect(api.discard).toHaveBeenCalledWith('m1');
    expect(items[1]!.danger).toBe(true);
  });

  it('Couldn’t confirm: Check the thread leads, since it may have arrived', () => {
    const items = sendStateItems(api, m({ failed: 'unknown' })) as Item[];
    expect(items.map((i) => i.label)).toEqual(['Check the thread', 'Try again', 'Delete message']);
    items[0]!.onSelect!();
    expect(api.refetchMsgs).toHaveBeenCalled();
  });

  it('Waiting for signal: Send now, Delete message', () => {
    const items = sendStateItems(api, m({ waiting: true })) as Item[];
    expect(items.map((i) => i.label)).toEqual(['Send now', 'Delete message']);
    items[0]!.onSelect!();
    expect(api.sendWaiting).toHaveBeenCalled();
    expect(sendStateLabel(m({ waiting: true }))).toBe('This message is waiting for signal');
  });
});
