import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Layer 3 of the input-keyboards test method (2026-12-03): the shell's Report a problem sheet, rendered. Its one field is
// a notes box: Return starts a new line and never sends the report; the sheet's Send sends it.

const send = vi.hoisted(() => vi.fn<(text: string, place: unknown) => Promise<boolean>>());
vi.mock('@/clubhouse/data/report-problem', () => ({ emailProblemReport: vi.fn(async () => ({ ok: false, reason: 'unavailable' })) }));
vi.mock('@/clubhouse/lib/report-problem', async (orig) => ({ ...(await orig<typeof import('../../lib/report-problem')>()), sendProblemReport: send }));
vi.mock('@/clubhouse/ui/Toast', () => ({ useToast: () => vi.fn() }));
vi.mock('@/clubhouse/lib/haptics', () => ({ haptic: vi.fn() }));
vi.mock('@/clubhouse/lib/track', () => ({ chTrail: vi.fn() }));
vi.mock('@/clubhouse/lib/use-phone', () => ({ useChPhone: () => true }));
vi.mock('@/lib/utils/capacitor', () => ({ isNativeApp: () => false }));

import '../../__tests__/dialog-polyfill';
import { expectDeclaredKeyboards, expectKeyboard, onTouchKeyboard } from '../../ui/__tests__/keyboard-fields';
import { ReportProblemHost } from '../ReportProblem';
import { openReportProblem } from '../report-open';

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  send.mockReset();
  send.mockResolvedValue(true);
});
afterEach(() => {
  act(() => vi.runOnlyPendingTimers());
  vi.useRealTimers();
  cleanup();
});

// These forms are typed on a phone: Return's labelled behaviour is a touch keyboard's (a desk's Enter is the browser's).
onTouchKeyboard();

describe('Report a problem', () => {
  it('is a notes box: Return is a new line and sends nothing', async () => {
    // A variable, not a string literal: jsx-a11y reads a literal `role` on any element as an ARIA role.
    const who = 'player' as const;
    render(<ReportProblemHost role={who} pathname="/golf/dashboard/rounds" search="" />);
    act(() => openReportProblem());
    const form = document.querySelector('dialog form')!;
    expectDeclaredKeyboards(form);
    const field = screen.getByLabelText('What went wrong?') as HTMLTextAreaElement;
    expectKeyboard(field, { inputMode: 'text', enterKeyHint: 'enter', autoComplete: 'off', autoCapitalize: 'sentences' });
    const u = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await u.click(field);
    await u.keyboard('My score is wrong{Enter}Hole 7 shows a 9');
    expect(field.value).toBe('My score is wrong\nHole 7 shows a 9');
    expect(send).not.toHaveBeenCalled();
  });
});
