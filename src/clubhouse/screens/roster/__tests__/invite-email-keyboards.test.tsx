import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { expectDeclaredKeyboards, expectKeyboard, onTouchKeyboard } from '../../../ui/__tests__/keyboard-fields';
import { ToastProvider } from '../../../ui/Toast';
import { InviteByEmail } from '../InviteByEmail';

// The mocks of src/clubhouse/__tests__/roster-invite-email.test.tsx.
vi.mock('../../../lib/haptics', () => ({ haptic: vi.fn() }));
vi.mock('../../../lib/track', () => ({ chReport: vi.fn(), chTrail: vi.fn(), chTagSession: vi.fn() }));
const email = vi.hoisted(() => vi.fn());
vi.mock('@/app/golf/actions/team-management', () => ({ emailPlayerInvites: email }));

// Layer 3 of the input-keyboards test method (2026-12-03): the email keyboard, and a key that reads Send.
beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  email.mockReset().mockImplementation(async (emails: string[]) => ({ success: true, data: { sent: emails.length, failed: [] } }));
});
afterEach(() => {
  act(() => vi.runOnlyPendingTimers());
  vi.useRealTimers();
  cleanup();
});
const user = () => userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
const flush = async () => {
  for (let i = 0; i < 3; i++) {
    await act(async () => {
      vi.runOnlyPendingTimers();
      await Promise.resolve();
    });
  }
};

function show() {
  const { container } = render(
    <ToastProvider>
      <InviteByEmail enabled />
    </ToastProvider>,
  );
  return { container, box: screen.getByLabelText('Or email them') as HTMLInputElement };
}
const chips = () => Array.from(document.querySelectorAll('.ch-rs-em__chip > span:first-child')).map((n) => n.textContent);

// These forms are typed on a phone: Return's labelled behaviour is a touch keyboard's (a desk's Enter is the browser's).
onTouchKeyboard();

describe('Invite by email · keyboards', () => {
  it('opens the email keyboard, with no capitals or corrections, and its key reads Send', () => {
    const { container, box } = show();
    expectDeclaredKeyboards(container);
    expectKeyboard(box, { type: 'email', inputMode: 'email', autoCapitalize: 'none', autoComplete: 'off', enterKeyHint: 'send' });
    expect(box.getAttribute('autocorrect')).toBe('off');
    expect(box.getAttribute('spellcheck')).toBe('false');
  });

  it('Return with an address typed makes a chip and sends nothing', async () => {
    const u = user();
    const { box } = show();
    await u.click(box);
    await u.keyboard('eli@school.edu{Enter}');
    expect(chips()).toEqual(['eli@school.edu']);
    expect(box.value).toBe('');
    expect(document.activeElement).toBe(box);
    await flush();
    expect(email).not.toHaveBeenCalled();
  });

  it('Return on the empty field with addresses ready sends them once, however fast it is pressed again', async () => {
    let answer: (v: unknown) => void = () => {};
    email.mockImplementation(() => new Promise((r) => (answer = r)));
    const u = user();
    const { box } = show();
    await u.click(box);
    await u.keyboard('eli@school.edu{Enter}mia@school.edu{Enter}');
    expect(chips()).toEqual(['eli@school.edu', 'mia@school.edu']);
    await u.keyboard('{Enter}{Enter}');
    await flush();
    expect(email).toHaveBeenCalledTimes(1);
    expect(email.mock.calls[0]![0]).toEqual(['eli@school.edu', 'mia@school.edu']);
    await act(async () => answer({ success: true, data: { sent: 2, failed: [] } }));
    await flush();
    expect(email).toHaveBeenCalledTimes(1);
  });

  it('Return on the empty field sends nothing while an address can’t be read', async () => {
    const u = user();
    const { box } = show();
    await u.click(box);
    await u.keyboard('eli@school.edu{Enter}not-an-email{Enter}{Enter}');
    await flush();
    expect(email).not.toHaveBeenCalled();
  });
});
