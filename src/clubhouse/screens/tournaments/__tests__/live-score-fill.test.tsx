// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { tourFixture } from '../../../preview/fixtures-tournaments';
import { ClubhouseMarker } from '../../../shell/context';
import { CH_DRAFT_PREFIX } from '../../../lib/use-local-draft';
import { LiveRound } from '../LiveRound';
import '../../../__tests__/dialog-polyfill';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }), usePathname: () => '/golf/dashboard/tournaments', useSearchParams: () => new URLSearchParams() }));
const enterScore = vi.hoisted(() => vi.fn());
vi.mock('@/app/golf/actions/tournaments', () => ({ enterTournamentScore: enterScore, setTournamentRoundStatus: vi.fn() }));
vi.mock('@/app/golf/actions/tournaments-holes', () => ({ saveTournamentHole: vi.fn() }));
vi.mock('../../../ui/Toast', async (orig) => ({ ...(await orig<typeof import('../../../ui/Toast')>()), useToast: () => vi.fn(), useDelayedToast: () => () => () => {} }));

/**
 * KB-2 and KB-3 (owner picks, 3 Dec 2026) on the live score sheet: the nines finish the total, the to par shows as the
 * total is typed, and what the coach types is kept on this device until it saves.
 */
beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  enterScore.mockReset().mockResolvedValue({ success: true });
});
afterEach(() => {
  act(() => vi.runOnlyPendingTimers());
  vi.useRealTimers();
  cleanup();
  localStorage.clear();
});
const user = () => userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
const flush = async () => {
  await act(async () => {
    vi.runOnlyPendingTimers();
    await Promise.resolve();
  });
};

const live = tourFixture('live').live;
const par = live.course.holes.filter((h) => h.n <= live.event.format.holes).reduce((s, h) => s + h.par, 0);

function mount(userId: string | null = 'coach-1') {
  return render(
    <ClubhouseMarker {...{ role: "coach" as const }} userId={userId}>
      <LiveRound data={live} load="ready" phone />
    </ClubhouseMarker>,
  );
}

async function open(u: ReturnType<typeof user>) {
  await u.click(screen.getByRole('button', { name: /Theo Marchetti.*edit score/i }));
  const sheet = screen.getByRole('dialog', { name: 'Score for Theo Marchetti' });
  const field = (name: RegExp) => within(sheet).getByLabelText(name) as HTMLInputElement;
  return { sheet, field };
}

const drafts = () => Object.keys(localStorage).filter((k) => k.startsWith(CH_DRAFT_PREFIX));

describe('the live score sheet · the nines finish the total (KB-2)', () => {
  it('a total and one nine fill the other, quietly, with the sum it used', async () => {
    const u = user();
    mount();
    const { sheet, field } = await open(u);
    await u.clear(field(/^Round total/));
    await u.type(field(/^Round total/), '74');
    await u.clear(field(/^Front nine/));
    await u.type(field(/^Front nine/), '36');
    expect(field(/^Back nine/).value).toBe('38');
    expect(field(/^Back nine/).closest('.ch-tour-live-sheet__num')!.className).toContain('is-filled');
    expect(within(sheet).getByText('74 − 36')).toBeTruthy();
    expect(within(sheet).getByText('The back nine is what’s left of the total. Type it to change it.')).toBeTruthy();
  });

  it('both nines fill the total; the total shows its to par against the course', async () => {
    const u = user();
    mount();
    const { sheet, field } = await open(u);
    await u.clear(field(/^Round total/));
    await u.clear(field(/^Front nine/));
    await u.type(field(/^Front nine/), '36');
    await u.clear(field(/^Back nine/));
    await u.type(field(/^Back nine/), '38');
    expect(field(/^Round total/).value).toBe('74');
    const aside = within(sheet).getByText(`par ${par}`, { exact: false });
    expect(aside.textContent).toContain(`par ${par}`);
    expect(field(/^Round total/).getAttribute('aria-describedby')).toBeTruthy();
  });

  it('a typed total that disagrees with the nines is never overwritten: Save refuses', async () => {
    const u = user();
    mount();
    const { sheet, field } = await open(u);
    await u.clear(field(/^Round total/));
    await u.type(field(/^Round total/), '74');
    await u.clear(field(/^Front nine/));
    await u.type(field(/^Front nine/), '36');
    // Overtyping the filled back nine makes it the coach's.
    await u.clear(field(/^Back nine/));
    await u.type(field(/^Back nine/), '36');
    expect(field(/^Round total/).value).toBe('74');
    await u.click(within(sheet).getByRole('button', { name: 'Save score' }));
    await flush();
    expect(enterScore).not.toHaveBeenCalled();
    expect(within(sheet).getByText('The nines add to 72, not 74.')).toBeTruthy();
  });
});

describe('the live score sheet · drafts (KB-3)', () => {
  it('keeps what was typed on this device, offers it back, and clears it once saved', async () => {
    const u = user();
    const first = mount();
    let s = await open(u);
    await u.clear(s.field(/^Round total/));
    await u.type(s.field(/^Round total/), '74');
    await u.clear(s.field(/^Front nine/));
    await u.type(s.field(/^Front nine/), '36');
    expect(drafts()).toHaveLength(1);
    expect(drafts()[0]).toContain('coach-1');
    // Only what the coach typed is kept, never what the sheet filled.
    expect(JSON.parse(localStorage.getItem(drafts()[0]!)!).value.form).toMatchObject({ total: '74', front: '36', back: '' });
    expect(within(s.sheet).getByText(/Draft kept on this device/)).toBeTruthy();
    // The web view dies: nothing was saved.
    first.unmount();

    mount();
    s = await open(u);
    expect(within(s.sheet).getByRole('region', { name: 'Pick up where you left off?' })).toBeTruthy();
    await u.click(within(s.sheet).getByRole('button', { name: 'Continue' }));
    expect(s.field(/^Round total/).value).toBe('74');
    expect(s.field(/^Front nine/).value).toBe('36');
    expect(s.field(/^Back nine/).value).toBe('38');
    await u.click(within(s.sheet).getByRole('button', { name: 'Save score' }));
    await flush();
    expect(enterScore).toHaveBeenCalledTimes(1);
    expect(enterScore.mock.calls[0]![2]).toMatchObject({ total: 74, front: 36, back: 38 });
    await vi.waitFor(() => expect(drafts()).toHaveLength(0));
  });

  it('Start over drops the draft', async () => {
    const u = user();
    const first = mount();
    let s = await open(u);
    await u.clear(s.field(/^Round total/));
    await u.type(s.field(/^Round total/), '74');
    first.unmount();
    mount();
    s = await open(u);
    await u.click(within(s.sheet).getByRole('button', { name: 'Start over' }));
    expect(drafts()).toHaveLength(0);
    expect(within(s.sheet).queryByRole('region', { name: 'Pick up where you left off?' })).toBeNull();
  });

  it('another coach on the same phone never sees it', async () => {
    const u = user();
    const first = mount('coach-1');
    const s = await open(u);
    await u.clear(s.field(/^Round total/));
    await u.type(s.field(/^Round total/), '74');
    first.unmount();
    mount('coach-2');
    const other = await open(u);
    expect(within(other.sheet).queryByRole('region', { name: 'Pick up where you left off?' })).toBeNull();
  });

  it('outside the shell (no one signed in) nothing is kept', async () => {
    const u = user();
    mount(null);
    const s = await open(u);
    await u.clear(s.field(/^Round total/));
    await u.type(s.field(/^Round total/), '74');
    expect(drafts()).toHaveLength(0);
  });
});
