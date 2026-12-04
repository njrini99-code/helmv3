import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { tourFixture } from '../../../preview/fixtures-tournaments';
import { expectDeclaredKeyboards, expectDigitPad, expectKeyboard, onTouchKeyboard } from '../../../ui/__tests__/keyboard-fields';
import { FieldSheet } from '../round-actions';
import '../../../__tests__/dialog-polyfill';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }) }));
const saveField = vi.hoisted(() => vi.fn());
vi.mock('@/app/golf/actions/tournaments', () => ({ saveTournamentField: saveField, substituteTournamentPlayer: vi.fn(), markTournament: vi.fn() }));
vi.mock('../../../ui/Toast', async (orig) => ({ ...(await orig<typeof import('../../../ui/Toast')>()), useToast: () => vi.fn(), useDelayedToast: () => () => () => {} }));

// Layer 3 of the input-keyboards test method (2026-12-03): the field sheet's keyboards, and Return doing what its key says.
beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  saveField.mockReset().mockResolvedValue({ success: true });
});
afterEach(() => {
  act(() => vi.runOnlyPendingTimers());
  vi.useRealTimers();
  cleanup();
});
const user = () => userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
const flush = async () => {
  await act(async () => {
    vi.runOnlyPendingTimers();
    await Promise.resolve();
  });
};

const event = tourFixture('ready').home.events.find((e) => e.status === 'complete' && (e.field?.teams.length ?? 0) > 2)!;

// These forms are typed on a phone: Return's labelled behaviour is a touch keyboard's (a desk's Enter is the browser's).
onTouchKeyboard();

describe('the field sheet · keyboards', () => {
  it('opens the digit pad for places and round totals, text for team names', async () => {
    render(<FieldSheet open onClose={vi.fn()} event={event} />);
    const dialog = await screen.findByRole('dialog');
    expectDeclaredKeyboards(dialog);
    for (const el of within(dialog).getAllByLabelText(/^Place/)) expectDigitPad(el);
    for (const el of within(dialog).getAllByLabelText(/^R\d$/)) expectDigitPad(el);
    for (const el of within(dialog).getAllByLabelText('Team name')) expectKeyboard(el, { inputMode: 'text', type: 'text' });
  });

  it('every box reads Done: Return on our place saves the field once, as the hidden submit always did', async () => {
    const u = user();
    render(<FieldSheet open onClose={vi.fn()} event={event} />);
    const dialog = await screen.findByRole('dialog');
    for (const el of [...within(dialog).getAllByLabelText(/^Place/), ...within(dialog).getAllByLabelText(/^R\d$/), ...within(dialog).getAllByLabelText('Team name')]) {
      expect(el.getAttribute('enterkeyhint')).toBe('done');
    }
    const ours = within(dialog).getAllByLabelText(/^Place/)[0]!;
    const submits = vi.fn();
    (ours as HTMLInputElement).form!.addEventListener('submit', submits);
    await u.click(ours);
    await u.keyboard('{Enter}');
    await flush();
    expect(submits).toHaveBeenCalledTimes(1);
    expect(saveField).toHaveBeenCalledTimes(1);
  });

  it('the last place reads Done and saves the field once', async () => {
    const u = user();
    render(<FieldSheet open onClose={vi.fn()} event={event} />);
    const dialog = await screen.findByRole('dialog');
    const places = within(dialog).getAllByLabelText(/^Place/);
    const last = places[places.length - 1]!;
    const submits = vi.fn();
    (last as HTMLInputElement).form!.addEventListener('submit', submits);
    await u.click(last);
    expect(last.getAttribute('enterkeyhint')).toBe('done');
    await u.keyboard('{Enter}');
    await flush();
    expect(submits).toHaveBeenCalledTimes(1);
    expect(saveField).toHaveBeenCalledTimes(1);
  });
});
