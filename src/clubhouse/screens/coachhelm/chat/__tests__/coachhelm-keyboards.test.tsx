import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Layer 3 of the input-keyboards test method (2026-12-03): CoachHelm's Ask box, rendered. It is a message keyboard whose
// key reads Send: Return sends the question once, Shift+Return is a new line.

vi.mock('@/clubhouse/lib/haptics', () => ({ haptic: vi.fn() }));
vi.mock('@/clubhouse/lib/track', () => ({ chReport: vi.fn(), chTrail: vi.fn(), chTagSession: vi.fn() }));

import { RouteScope } from '../../../../lib/session-state';
import { ToastProvider } from '../../../../ui/Toast';
import { expectDeclaredKeyboards, expectKeyboard, onTouchKeyboard } from '../../../../ui/__tests__/keyboard-fields';
import { AskComposer } from '../Composer';

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  window.sessionStorage.clear();
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(() => {
  act(() => vi.runOnlyPendingTimers());
  vi.useRealTimers();
  cleanup();
  vi.unstubAllGlobals();
});

function show(onSend: (text: string) => void, phone = false) {
  render(
    <RouteScope.Provider value="/golf/coachhelm">
      <ToastProvider>
        <AskComposer variant="hero" draftKey="coach-1:new" phone={phone} players={[]} busy={false} failed={false} blocked={false} onSend={onSend} onStop={vi.fn()} />
      </ToastProvider>
    </RouteScope.Provider>,
  );
  return screen.getByRole('textbox', { name: 'Ask CoachHelm' }) as HTMLTextAreaElement;
}

// These forms are typed on a phone: Return's labelled behaviour is a touch keyboard's (a desk's Enter is the browser's).
onTouchKeyboard();

describe('the Ask box', () => {
  it('is a message keyboard whose key reads Send', () => {
    const box = show(vi.fn());
    expectDeclaredKeyboards(document.querySelector('.ch-ask-cmp')!);
    expectKeyboard(box, { inputMode: 'text', enterKeyHint: 'send', autoComplete: 'off', autoCapitalize: 'sentences' });
    expect(box.hasAttribute('type')).toBe(false);
  });

  it.each([false, true])('Return sends the question once; Shift+Return is a new line (phone %s)', async (phone) => {
    const onSend = vi.fn();
    const box = show(onSend, phone);
    const u = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await u.click(box);
    await u.keyboard('Where is the team{Shift>}{Enter}{/Shift}losing strokes?');
    expect(box.value).toBe('Where is the team\nlosing strokes?');
    expect(onSend).not.toHaveBeenCalled();
    await u.keyboard('{Enter}');
    expect(onSend).toHaveBeenCalledTimes(1);
    expect(onSend).toHaveBeenCalledWith('Where is the team\nlosing strokes?');
    // Sent, the box is empty, so a second Return sends nothing.
    expect(box.value).toBe('');
    await u.keyboard('{Enter}');
    expect(onSend).toHaveBeenCalledTimes(1);
  });
});
