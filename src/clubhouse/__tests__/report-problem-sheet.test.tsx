// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Report a problem's sheet (CH-1912, CH-1005): Send is off while the field is empty; the report goes to Sentry and to
 * the owners' email side by side, and either landing is sent; both refused keeps the words, says so and offers Try again;
 * a sent one closes with a toast. The email action is a fake: nothing is sent.
 */
const send = vi.hoisted(() => ({ fn: vi.fn<(text: string, place: unknown) => Promise<boolean>>() }));
const mail = vi.hoisted(() => ({ fn: vi.fn<(input: unknown) => Promise<{ ok: boolean; reason?: string }>>() }));
vi.mock('../data/report-problem', () => ({ emailProblemReport: mail.fn }));
vi.mock('../lib/signal', async (orig) => ({ ...(await orig<typeof import('../lib/signal')>()), readSignalTrail: () => ['open rounds'], readSignalPlatform: () => 'ios-app' }));
const toast = vi.hoisted(() => vi.fn());
vi.mock('../lib/report-problem', async (orig) => ({ ...(await orig<typeof import('../lib/report-problem')>()), sendProblemReport: send.fn }));
vi.mock('../ui/Toast', () => ({ useToast: () => toast }));
vi.mock('../lib/haptics', () => ({ haptic: vi.fn() }));
vi.mock('../lib/track', () => ({ chTrail: vi.fn() }));
vi.mock('../lib/use-phone', () => ({ useChPhone: () => true }));
vi.mock('@/lib/utils/capacitor', () => ({ isNativeApp: () => false }));

import { ReportProblemHost } from '../shell/ReportProblem';
import { openReportProblem } from '../shell/report-open';
import { REPORT_TIMEOUT_MS } from '../lib/report-problem';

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
  mail.fn.mockReset();
  // Unless a test says otherwise the email doesn't land, so Sentry's answer decides, as it did before the email.
  mail.fn.mockResolvedValue({ ok: false, reason: 'unavailable' });
  toast.mockReset();
});

function openSheet() {
  const who = 'player' as const;
  render(<ReportProblemHost role={who} pathname="/golf/dashboard/rounds" search="?view=library" />);
  act(() => openReportProblem());
  return {
    field: () => screen.getByLabelText('What went wrong?') as HTMLTextAreaElement,
    action: (name: RegExp) => screen.getByRole('button', { name, hidden: true }) as HTMLButtonElement,
  };
}

describe('Report a problem sheet', () => {
  it('CH-1912 opens from the shell event with one field and the line saying what goes with it; Send is off while empty', () => {
    const { field, action } = openSheet();
    expect(screen.getByRole('heading', { name: 'Report a problem', hidden: true })).toBeTruthy();
    expect(field().value).toBe('');
    expect(screen.getByText(/screen you’re on and your last few steps/)).toBeTruthy();
    expect(action(/^Send$/).disabled).toBe(true);
    fireEvent.change(field(), { target: { value: '   ' } });
    expect(action(/^Send$/).disabled).toBe(true);
    fireEvent.change(field(), { target: { value: 'My score is wrong' } });
    expect(action(/^Send$/).disabled).toBe(false);
    expect(field().maxLength).toBe(2000);
  });

  it('CH-1005 a failed send keeps the words, says it didn’t send and offers Try again', async () => {
    send.fn.mockResolvedValueOnce(false);
    const { field, action } = openSheet();
    fireEvent.change(field(), { target: { value: 'The 7th hole shows a 9' } });
    await act(async () => {
      fireEvent.click(action(/^Send$/));
    });
    expect(send.fn).toHaveBeenCalledWith('The 7th hole shows a 9', { role: 'player', pathname: '/golf/dashboard/rounds', search: '?view=library' });
    expect(field().value).toBe('The 7th hole shows a 9');
    expect(screen.getByText(/didn’t send/)).toBeTruthy();
    expect(field().getAttribute('aria-invalid')).toBe('true');
    expect(toast).not.toHaveBeenCalled();
    // Try again sends the same words.
    send.fn.mockResolvedValueOnce(true);
    await act(async () => {
      fireEvent.click(action(/^Try again$/));
    });
    expect(send.fn).toHaveBeenLastCalledWith('The 7th hole shows a 9', expect.anything());
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Report sent' }));
    expect(screen.queryByLabelText('What went wrong?')).toBeNull();
  });

  it('while sending, the field is held and Send can’t be pressed twice', async () => {
    let resolve: (ok: boolean) => void = () => undefined;
    send.fn.mockImplementationOnce(() => new Promise<boolean>((r) => (resolve = r)));
    const { field, action } = openSheet();
    fireEvent.change(field(), { target: { value: 'Nothing happened when I tapped Save' } });
    await act(async () => {
      fireEvent.click(action(/^Send$/));
    });
    // A busy key stays focusable: aria-disabled, not the disabled attribute (component behaviour audit 2026-12-03, B1).
    expect(action(/Sending/).getAttribute('aria-disabled')).toBe('true');
    expect(field().readOnly).toBe(true);
    fireEvent.click(action(/Sending/));
    expect(send.fn).toHaveBeenCalledTimes(1);
    await act(async () => resolve(true));
    expect(toast).toHaveBeenCalledTimes(1);
  });

  it('CH-1005 offline, it sends nothing and says to reconnect, keeping the words', async () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    try {
      const { field, action } = openSheet();
      fireEvent.change(field(), { target: { value: 'Stats look wrong' } });
      await act(async () => {
        fireEvent.click(action(/^Send$/));
      });
      expect(send.fn).not.toHaveBeenCalled();
      expect(screen.getByText(/You’re offline/)).toBeTruthy();
      expect(field().value).toBe('Stats look wrong');
    } finally {
      online.mockRestore();
    }
  });
  it('CH-1912 sends the same report to the owners’ email beside Sentry, with the screen, platform and last steps', async () => {
    send.fn.mockResolvedValueOnce(true);
    mail.fn.mockResolvedValueOnce({ ok: true });
    const { field, action } = openSheet();
    fireEvent.change(field(), { target: { value: 'The 7th hole shows a 9' } });
    await act(async () => {
      fireEvent.click(action(/^Send$/));
    });
    expect(send.fn).toHaveBeenCalledTimes(1);
    expect(mail.fn).toHaveBeenCalledTimes(1);
    expect(mail.fn).toHaveBeenCalledWith({
      text: 'The 7th hole shows a 9',
      page: expect.stringMatching(/^P\d{3}$/),
      route: expect.anything(),
      platform: 'ios-app',
      steps: ['open rounds'],
    });
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Report sent' }));
  });

  it('CH-1912 Sentry refusing (out of quota) is still sent when the email lands', async () => {
    send.fn.mockResolvedValueOnce(false);
    mail.fn.mockResolvedValueOnce({ ok: true });
    const { field, action } = openSheet();
    fireEvent.change(field(), { target: { value: 'Stats look wrong' } });
    await act(async () => {
      fireEvent.click(action(/^Send$/));
    });
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Report sent' }));
    expect(screen.queryByLabelText('What went wrong?')).toBeNull();
  });

  it('CH-1912 the email failing or throwing never stops the Sentry send, and Sentry landing is sent', async () => {
    send.fn.mockResolvedValueOnce(true);
    mail.fn.mockRejectedValueOnce(new Error('network down'));
    const { field, action } = openSheet();
    fireEvent.change(field(), { target: { value: 'Save did nothing' } });
    await act(async () => {
      fireEvent.click(action(/^Send$/));
    });
    expect(send.fn).toHaveBeenCalledWith('Save did nothing', expect.anything());
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Report sent' }));
  });

  it('CH-1912 a hung email never holds the sheet: Sentry landing closes it at once', async () => {
    send.fn.mockResolvedValueOnce(true);
    mail.fn.mockReturnValueOnce(new Promise(() => undefined));
    const { field, action } = openSheet();
    fireEvent.change(field(), { target: { value: 'Save did nothing' } });
    await act(async () => {
      fireEvent.click(action(/^Send$/));
    });
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Report sent' }));
    expect(screen.queryByLabelText('What went wrong?')).toBeNull();
  });

  it('CH-1005 neither send answering, the sheet lets go after the 12 s wait with the words kept', async () => {
    vi.useFakeTimers();
    try {
      send.fn.mockReturnValueOnce(new Promise(() => undefined));
      mail.fn.mockReturnValueOnce(new Promise(() => undefined));
      const { field, action } = openSheet();
      fireEvent.change(field(), { target: { value: 'Stats look wrong' } });
      await act(async () => {
        fireEvent.click(action(/^Send$/));
      });
      expect(action(/Sending/)).toBeTruthy();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(REPORT_TIMEOUT_MS);
      });
      expect(screen.getByText(/didn’t send/)).toBeTruthy();
      expect(field().value).toBe('Stats look wrong');
      expect(action(/^Try again$/).disabled).toBe(false);
      expect(toast).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('CH-1005 offline, the email is not tried either', async () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    try {
      const { field, action } = openSheet();
      fireEvent.change(field(), { target: { value: 'Stats look wrong' } });
      await act(async () => {
        fireEvent.click(action(/^Send$/));
      });
      expect(mail.fn).not.toHaveBeenCalled();
    } finally {
      online.mockRestore();
    }
  });
});
