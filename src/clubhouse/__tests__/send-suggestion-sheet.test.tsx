// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Send a suggestion's sheet (CH-1913, CH-1006): Send is off while the field is empty; a failed send keeps the words, says
 * so and offers Try again; a sent one closes with "Thanks, the team will read it". The action is a fake.
 */
type Result = { ok: true } | { ok: false; reason: string };
const send = vi.hoisted(() => ({ fn: vi.fn<(input: unknown) => Promise<Result>>() }));
const toast = vi.hoisted(() => vi.fn());
vi.mock('../data/suggestion', () => ({ sendSuggestion: send.fn }));
vi.mock('../ui/Toast', () => ({ useToast: () => toast }));
vi.mock('../lib/haptics', () => ({ haptic: vi.fn() }));
vi.mock('../lib/track', () => ({ chTrail: vi.fn() }));
vi.mock('../lib/use-phone', () => ({ useChPhone: () => true }));
vi.mock('@/lib/utils/capacitor', () => ({ isNativeApp: () => false }));

import { SendSuggestionHost } from '../shell/SendSuggestion';
import { openSendSuggestion } from '../shell/suggestion-open';

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function close() {
    this.removeAttribute('open');
  };
});
beforeEach(() => {
  send.fn.mockReset();
  toast.mockReset();
});

const LABEL = 'What would make Clubhouse better?';

function openSheet() {
  const who = 'coach' as const;
  render(<SendSuggestionHost role={who} pathname="/golf/dashboard/roster" search="" />);
  act(() => openSendSuggestion());
  return {
    field: () => screen.getByLabelText(LABEL) as HTMLTextAreaElement,
    action: (name: RegExp) => screen.getByRole('button', { name, hidden: true }) as HTMLButtonElement,
  };
}

async function press(button: HTMLButtonElement) {
  await act(async () => {
    fireEvent.click(button);
  });
}

describe('Send a suggestion sheet', () => {
  it('CH-1913 opens from the shell event with one field and the line saying who it goes to; Send is off while empty', () => {
    const { field, action } = openSheet();
    expect(screen.getByRole('heading', { name: 'Send a suggestion', hidden: true })).toBeTruthy();
    expect(screen.getByText(/goes to the Helm team with your name and team/)).toBeTruthy();
    expect(action(/^Send$/).disabled).toBe(true);
    fireEvent.change(field(), { target: { value: '  ' } });
    expect(action(/^Send$/).disabled).toBe(true);
    fireEvent.change(field(), { target: { value: 'Let me filter rounds by course' } });
    expect(action(/^Send$/).disabled).toBe(false);
    expect(field().maxLength).toBe(2000);
  });

  it('shows the counter only near the 2000 limit', () => {
    const { field } = openSheet();
    fireEvent.change(field(), { target: { value: 'x'.repeat(100) } });
    expect(screen.queryByText(/of 2000 characters/)).toBeNull();
    fireEvent.change(field(), { target: { value: 'x'.repeat(1850) } });
    expect(screen.getByText('1850 of 2000 characters')).toBeTruthy();
  });

  it('sends the words with the screen and platform, never who sent it; sent, it closes with the thanks toast', async () => {
    send.fn.mockResolvedValueOnce({ ok: true });
    const { field, action } = openSheet();
    fireEvent.change(field(), { target: { value: 'Let me filter rounds by course' } });
    await press(action(/^Send$/));
    expect(send.fn).toHaveBeenCalledWith({ text: 'Let me filter rounds by course', page: 'P003', route: '/golf/dashboard/roster', platform: expect.any(String) });
    expect(Object.keys(send.fn.mock.calls[0]?.[0] as object).sort()).toEqual(['page', 'platform', 'route', 'text']);
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Thanks, the team will read it', code: 'CH-1913' }));
    expect(screen.queryByLabelText(LABEL)).toBeNull();
  });

  it('CH-1006 a failed send keeps the words, says it didn’t send and offers Try again', async () => {
    send.fn.mockResolvedValueOnce({ ok: false, reason: 'unavailable' });
    const { field, action } = openSheet();
    fireEvent.change(field(), { target: { value: 'A dark mode for the calendar' } });
    await press(action(/^Send$/));
    expect(field().value).toBe('A dark mode for the calendar');
    expect(screen.getByText(/didn’t send/)).toBeTruthy();
    expect(field().getAttribute('aria-invalid')).toBe('true');
    expect(toast).not.toHaveBeenCalled();
    send.fn.mockResolvedValueOnce({ ok: true });
    await press(action(/^Try again$/));
    expect(send.fn).toHaveBeenLastCalledWith(expect.objectContaining({ text: 'A dark mode for the calendar' }));
    expect(toast).toHaveBeenCalledTimes(1);
  });

  it('CH-1006 a request that throws (network, a new deploy) is a failure that keeps the words', async () => {
    send.fn.mockRejectedValueOnce(new Error('Failed to fetch'));
    const { field, action } = openSheet();
    fireEvent.change(field(), { target: { value: 'Bigger score buttons' } });
    await press(action(/^Send$/));
    expect(field().value).toBe('Bigger score buttons');
    expect(action(/^Try again$/)).toBeTruthy();
  });

  it('CH-1006 rate-limited, it says to try later and keeps the words', async () => {
    send.fn.mockResolvedValueOnce({ ok: false, reason: 'rate-limited' });
    const { field, action } = openSheet();
    fireEvent.change(field(), { target: { value: 'One more idea' } });
    await press(action(/^Send$/));
    expect(screen.getByText(/sent a few in the last hour/)).toBeTruthy();
    expect(field().value).toBe('One more idea');
  });

  it('while sending, the field is held and Send can’t be pressed twice', async () => {
    let resolve: (r: Result) => void = () => undefined;
    send.fn.mockImplementationOnce(() => new Promise<Result>((r) => (resolve = r)));
    const { field, action } = openSheet();
    fireEvent.change(field(), { target: { value: 'Show the course name on each round' } });
    await press(action(/^Send$/));
    // A busy key stays focusable: aria-disabled, not the disabled attribute (component behaviour audit 2026-12-03, B1).
    expect(action(/Sending/).getAttribute('aria-disabled')).toBe('true');
    expect(field().readOnly).toBe(true);
    fireEvent.click(action(/Sending/));
    expect(send.fn).toHaveBeenCalledTimes(1);
    await act(async () => resolve({ ok: true }));
    expect(toast).toHaveBeenCalledTimes(1);
  });

  it('CH-1006 offline, it sends nothing and says to reconnect, keeping the words', async () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    try {
      const { field, action } = openSheet();
      fireEvent.change(field(), { target: { value: 'Stats on the phone' } });
      await press(action(/^Send$/));
      expect(send.fn).not.toHaveBeenCalled();
      expect(screen.getByText(/You’re offline/)).toBeTruthy();
      expect(field().value).toBe('Stats on the phone');
    } finally {
      online.mockRestore();
    }
  });
});
