// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { tourFixture } from '../../../preview/fixtures-tournaments';
import { expectDeclaredKeyboards, expectDigitPad, expectKeyboard, onTouchKeyboard } from '../../../ui/__tests__/keyboard-fields';
import { LiveRound } from '../LiveRound';
import '../../../__tests__/dialog-polyfill';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }), usePathname: () => '/golf/dashboard/tournaments', useSearchParams: () => new URLSearchParams() }));
const enterScore = vi.hoisted(() => vi.fn());
vi.mock('@/app/golf/actions/tournaments', () => ({ enterTournamentScore: enterScore, setTournamentRoundStatus: vi.fn() }));
vi.mock('@/app/golf/actions/tournaments-holes', () => ({ saveTournamentHole: vi.fn() }));
vi.mock('../../../ui/Toast', async (orig) => ({ ...(await orig<typeof import('../../../ui/Toast')>()), useToast: () => vi.fn(), useDelayedToast: () => () => () => {} }));

// Layer 3 of the input-keyboards test method (2026-12-03): the live score sheet, the round's score entry on a phone.
beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  enterScore.mockReset().mockResolvedValue({ success: true });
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

const live = tourFixture('live').live;

async function openSheet(u: ReturnType<typeof user>) {
  render(<LiveRound data={live} load="ready" phone />);
  await u.click(screen.getByRole('button', { name: /Theo Marchetti.*edit score/i }));
  const sheet = screen.getByRole('dialog', { name: 'Score for Theo Marchetti' });
  const field = (name: RegExp) => within(sheet).getByLabelText(name) as HTMLInputElement;
  return { sheet, field };
}

// These forms are typed on a phone: Return's labelled behaviour is a touch keyboard's (a desk's Enter is the browser's).
onTouchKeyboard();

describe('the live score sheet · keyboards', () => {
  it('opens the digit pad for the total and the nines, and text for the note', async () => {
    const u = user();
    const { sheet, field } = await openSheet(u);
    expectDeclaredKeyboards(sheet);
    expectDigitPad(field(/^Round total/));
    expectDigitPad(field(/^Front nine/));
    expectDigitPad(field(/^Back nine/));
    expectKeyboard(field(/^Note/), { inputMode: 'text', type: 'text', enterKeyHint: 'done' });
  });

  it('the total and the nines read Done: Return on the total saves the score once', async () => {
    const u = user();
    const { field } = await openSheet(u);
    for (const re of [/^Round total/, /^Front nine/, /^Back nine/]) expect(field(re).getAttribute('enterkeyhint')).toBe('done');
    await u.clear(field(/^Round total/));
    await u.type(field(/^Round total/), '72');
    await u.clear(field(/^Front nine/));
    await u.clear(field(/^Back nine/));
    const submits = vi.fn();
    field(/^Round total/).form!.addEventListener('submit', submits);
    await u.click(field(/^Round total/));
    await u.keyboard('{Enter}');
    await flush();
    expect(submits).toHaveBeenCalledTimes(1);
    expect(enterScore).toHaveBeenCalledTimes(1);
  });

  it('withdrew-after-hole opens the digit pad and reads Done', async () => {
    const u = user();
    const { field } = await openSheet(u);
    await u.selectOptions(field(/^How the round ended/), 'wd');
    const wd = field(/^Withdrew after hole/);
    expectDigitPad(wd);
    expect(wd.getAttribute('enterkeyhint')).toBe('done');
  });

  it('Done on the note saves the score once', async () => {
    const u = user();
    const { field } = await openSheet(u);
    await u.clear(field(/^Round total/));
    await u.type(field(/^Round total/), '72');
    await u.clear(field(/^Front nine/));
    await u.clear(field(/^Back nine/));
    const submits = vi.fn();
    field(/^Note/).form!.addEventListener('submit', submits);
    await u.click(field(/^Note/));
    await u.keyboard('Steady{Enter}');
    await flush();
    expect(submits).toHaveBeenCalledTimes(1);
    expect(enterScore).toHaveBeenCalledTimes(1);
    expect(enterScore.mock.calls[0]![2]).toMatchObject({ total: 72, note: 'Steady' });
  });
});
