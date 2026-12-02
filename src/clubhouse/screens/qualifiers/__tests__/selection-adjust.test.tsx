/**
 * Qualifiers audit 2026-12-02 in Manage selections: confirm asks first when rounds are owed (Q7), a confirmed squad
 * reopens (and only then can change), and a player out of the field says why instead of "No round yet".
 */
import { LazyMotion, domAnimation } from 'motion/react';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '../../../__tests__/dialog-polyfill';
import type { ChQCandidate, ChQSelectionData } from '../../../data/qualifiers';
import { ToastProvider } from '../../../ui/Toast';
import { QualifierSelection } from '../QualifierSelection';
import type { ChQSelectionWrites } from '../writes';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), back: vi.fn() }), usePathname: () => '/golf/dashboard/qualifiers/q1/selection' }));
afterEach(cleanup);

const cand = (playerId: string, name: string, o: Partial<ChQCandidate> = {}): ChQCandidate => ({
  playerId,
  name,
  rank: 1,
  toPar: 2,
  total: 146,
  rounds: 2,
  onScore: true,
  pick: null,
  selected: false,
  ...o,
});
const data = (o: Partial<ChQSelectionData> = {}): ChQSelectionData => ({
  id: 'q1',
  name: 'Fall qualifier',
  status: 'in_progress',
  selectionState: 'closed',
  squad: 1,
  picks: 0,
  candidates: [cand('ana', 'Ana Ortiz'), cand('wd', 'Wes Dale', { rank: null, onScore: false, rounds: 1, out: 'withdrawn' })],
  numRounds: 3,
  ...o,
});
const ok = async () => ({ success: true });
const writes = () =>
  ({
    advance: vi.fn(ok),
    setPick: vi.fn(ok),
    removePick: vi.fn(ok),
    chooseTie: vi.fn(ok),
    confirm: vi.fn(async () => ({ success: true, data: { notified: true } })),
    reopen: vi.fn(async () => ({ success: true, data: { notified: true } })),
    setEntryStatus: vi.fn(ok),
    correct: vi.fn(async () => ({ success: true, data: { notified: true } })),
  }) as unknown as ChQSelectionWrites & { [K in keyof ChQSelectionWrites]-?: ReturnType<typeof vi.fn> };
const draw = (d: ChQSelectionData, w: ChQSelectionWrites) =>
  render(
    <LazyMotion features={domAnimation}>
      <ToastProvider>
        <div className="ch-root" data-ui="clubhouse">
          <QualifierSelection data={d} writes={w} />
        </div>
      </ToastProvider>
    </LazyMotion>,
  );

describe('Q7: confirm with rounds still owed', () => {
  it('says how many are owed, and its yes is "Confirm anyway", sent as such', async () => {
    const user = userEvent.setup();
    const w = writes();
    draw(data({ owed: 2 }), w);
    await user.click(screen.getByRole('button', { name: 'Confirm squad' }));
    const dialog = await waitFor(() => {
      const d = document.querySelector('[data-ch-code="CH-09505"]');
      expect(d).not.toBeNull();
      return d as HTMLElement;
    });
    expect(dialog.textContent).toContain('2 rounds are still to be played');
    await user.click(within(dialog).getByRole('button', { name: 'Confirm anyway' }));
    await waitFor(() => expect(w.confirm).toHaveBeenCalledWith('q1', ['ana'], true));
  });
  it('with nothing owed it is the plain confirm', async () => {
    const user = userEvent.setup();
    const w = writes();
    draw(data(), w);
    await user.click(screen.getByRole('button', { name: 'Confirm squad' }));
    const dialog = document.querySelector('[data-ch-code="CH-09505"]') as HTMLElement;
    await user.click(within(dialog).getByRole('button', { name: 'Confirm squad' }));
    await waitFor(() => expect(w.confirm).toHaveBeenCalledWith('q1', ['ana'], false));
  });
});

describe('a confirmed squad', () => {
  it('offers Reopen squad, which asks first and then reopens', async () => {
    const user = userEvent.setup();
    const w = writes();
    draw(data({ selectionState: 'selected', candidates: [cand('ana', 'Ana Ortiz', { selected: true })] }), w);
    expect(screen.queryByRole('button', { name: 'Adjust a player' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Reopen squad' }));
    const dialog = await screen.findByRole('dialog', { name: 'Reopen the squad?' });
    await user.click(within(dialog).getByRole('button', { name: 'Reopen squad' }));
    await waitFor(() => expect(w.reopen).toHaveBeenCalledWith('q1'));
  });
});

describe('out of the field', () => {
  it('a withdrawn player says so, not "No round yet", and is listed with the reason', () => {
    draw(data({ reasons: { wd: { status: 'withdrawn', reason: 'Injured wrist' } } }), writes());
    const rest = screen.getByRole('region', { name: 'Rest of the field' });
    expect(within(rest).getByText('Withdrew')).toBeTruthy();
    expect(within(rest).queryByText('No round yet')).toBeNull();
    expect(screen.getByText('Injured wrist')).toBeTruthy();
  });
  it('a WD set without a reason row (a coach can set the entry status directly) still reads Withdrew, with no reason', () => {
    draw(data({ reasons: {} }), writes());
    const rest = screen.getByRole('region', { name: 'Rest of the field' });
    expect(within(rest).getByText('Withdrew')).toBeTruthy();
    expect(within(rest).queryByText('No round yet')).toBeNull();
    const log = document.querySelector('.ch-qfs-adjust__log') as HTMLElement;
    expect(within(log).getByText('Wes Dale')).toBeTruthy();
    expect(log.querySelector('.ch-qf-why')).toBeNull();
  });
  it('Adjust a player opens the sheet while selection is open, and saves a WD with its reason', async () => {
    const user = userEvent.setup();
    const w = writes();
    draw(data({ candidates: [cand('ana', 'Ana Ortiz')] }), w);
    await user.click(screen.getByRole('button', { name: 'Adjust a player' }));
    const dialog = await screen.findByRole('dialog', { name: 'Adjust a player' });
    await user.click(within(dialog).getByRole('radio', { name: 'Withdrew' }));
    await user.type(within(dialog).getByRole('textbox', { name: /Reason/ }), 'Family emergency');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(w.setEntryStatus).toHaveBeenCalledWith('q1', 'ana', 'withdrawn', 'Family emergency'));
  });
});
