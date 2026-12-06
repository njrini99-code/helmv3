/**
 * KB-1 (owner pick, 3 Dec 2026): in Adjust a player, the to par works itself out from the strokes and the round's par
 * (the page's roundPars: the tee's, else the par the round's cards agree on). Unknown, it is typed by hand with a ± key,
 * never guessed.
 */
import { LazyMotion, domAnimation } from 'motion/react';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '../../../__tests__/dialog-polyfill';
import type { ChQCandidate, ChQSelectionData } from '../../../data/qualifiers';
import { ToastProvider } from '../../../ui/Toast';
import { flipToParSign, signedDigits } from '../AdjustSheet';
import { adjustRoundPars, type ChQRound, type ChQRoundPar } from '../model';
import { QualifierSelection } from '../QualifierSelection';
import type { ChQSelectionWrites } from '../writes';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), back: vi.fn() }), usePathname: () => '/golf/dashboard/qualifiers/q1/selection' }));
afterEach(cleanup);

const cand = (playerId: string, name: string, o: Partial<ChQCandidate> = {}): ChQCandidate => ({ playerId, name, rank: 1, toPar: 2, total: 146, rounds: 2, onScore: true, pick: null, selected: false, slots: [74, 72, null], ...o });
const PARS: ChQRoundPar[] = [
  { number: 1, par: 72, from: 'tee', course: 'Finley GC', teeName: 'Blue' },
  { number: 2, par: 71, from: 'rounds', course: 'Hope Valley CC', teeName: null },
  { number: 3, par: null, from: null, course: null, teeName: null },
];
const data = (o: Partial<ChQSelectionData> = {}): ChQSelectionData => ({ id: 'q1', name: 'Fall qualifier', status: 'in_progress', selectionState: 'closed', squad: 1, picks: 0, candidates: [cand('ana', 'Ana Ortiz')], numRounds: 3, roundPars: PARS, ...o });
const writes = () =>
  ({
    advance: vi.fn(),
    setPick: vi.fn(),
    removePick: vi.fn(),
    chooseTie: vi.fn(),
    confirm: vi.fn(),
    reopen: vi.fn(),
    setEntryStatus: vi.fn(async () => ({ success: true })),
    correct: vi.fn(async () => ({ success: true, data: { notified: true } })),
  }) as unknown as ChQSelectionWrites & { correct: ReturnType<typeof vi.fn> };

async function openSheet(d: ChQSelectionData = data()) {
  const user = userEvent.setup();
  const w = writes();
  render(
    <LazyMotion features={domAnimation}>
      <ToastProvider>
        <div className="ch-root" data-ui="clubhouse">
          <QualifierSelection data={d} writes={w} />
        </div>
      </ToastProvider>
    </LazyMotion>,
  );
  await user.click(screen.getByRole('button', { name: 'Adjust a player' }));
  const sheet = await screen.findByRole('dialog', { name: 'Adjust a player' });
  const field = (name: string) => within(sheet).getByLabelText(name) as HTMLInputElement;
  const chooseRound = async (n: number) => user.selectOptions(within(sheet).getByLabelText('Round'), String(n));
  return { user, w, sheet, field, chooseRound };
}

describe('the to par works itself out (KB-1)', () => {
  it('from the tee’s par: strokes − par, read-only, with where the par comes from; Save sends it', async () => {
    const { user, w, sheet, field } = await openSheet();
    expect(field('Strokes').value).toBe('74');
    expect(field('To par').readOnly).toBe(true);
    expect(field('To par').value).toBe('+2');
    expect(within(sheet).getByText('Worked out from round 1’s par, 72 (Finley GC, Blue tees).')).toBeTruthy();
    await user.clear(field('Strokes'));
    await user.type(field('Strokes'), '70');
    expect(field('To par').value).toBe('−2');
    await user.type(within(sheet).getByLabelText('Note'), 'Card misread');
    await user.click(within(sheet).getByRole('button', { name: 'Save correction' }));
    await waitFor(() => expect(w.correct).toHaveBeenCalledWith('q1', { playerId: 'ana', round: 1, total: 70, toPar: -2, note: 'Card misread' }));
  });

  it('from the par the round’s cards agree on, and says so', async () => {
    const { sheet, field, chooseRound } = await openSheet();
    await chooseRound(2);
    expect(field('To par').value).toBe('+1');
    expect(within(sheet).getByText('Worked out from round 2’s par, 71, which every card in that round agrees on.')).toBeTruthy();
  });

  it('Change makes it typed by hand, starting from the worked-out number, with a ± key', async () => {
    const { user, w, sheet, field } = await openSheet();
    await user.click(within(sheet).getByRole('button', { name: 'Change' }));
    expect(field('To par').readOnly).toBe(false);
    expect(field('To par').value).toBe('2');
    await user.click(within(sheet).getByRole('button', { name: 'Below par' }));
    expect(field('To par').value).toBe('−2');
    expect(within(sheet).getByRole('button', { name: 'Work it out from par 72' })).toBeTruthy();
    await user.type(within(sheet).getByLabelText('Note'), 'Penalty dropped');
    await user.click(within(sheet).getByRole('button', { name: 'Save correction' }));
    await waitFor(() => expect(w.correct).toHaveBeenCalledWith('q1', expect.objectContaining({ total: 74, toPar: -2 })));
  });

  it('with the par unknown the field is typed by hand: never guessed', async () => {
    const { user, w, sheet, field, chooseRound } = await openSheet();
    await chooseRound(3);
    expect(field('To par').readOnly).toBe(false);
    expect(field('To par').value).toBe('');
    expect(within(sheet).getByText('Round 3’s par isn’t known, so type the to par. ± makes it below par.')).toBeTruthy();
    expect(within(sheet).queryByRole('button', { name: 'Change' })).toBeNull();
    await user.type(field('Strokes'), '75');
    await user.type(within(sheet).getByLabelText('Note'), 'Entered from the card');
    await user.click(within(sheet).getByRole('button', { name: 'Save correction' }));
    expect(w.correct).not.toHaveBeenCalled();
    expect(within(sheet).getByText('To par, a whole number such as 4 or −2')).toBeTruthy();
  });

  it('with no pars handed down at all, every round is typed by hand', async () => {
    const { field } = await openSheet(data({ roundPars: undefined }));
    expect(field('To par').readOnly).toBe(false);
  });
});

describe('the signed field', () => {
  it.each([
    ['', '-'],
    ['2', '-2'],
    ['-2', '2'],
  ])('± flips %j to %j', (from, to) => expect(flipToParSign(from)).toBe(to));
  it.each([
    ['−2', '-2'],
    ['-2', '-2'],
    ['2-', '2'],
    ['+4', '4'],
    ['1a2', '12'],
  ])('keeps digits and one leading minus: %j → %j', (from, to) => expect(signedDigits(from)).toBe(to));
});

describe('adjustRoundPars', () => {
  const round = (number: number, total: number, toPar: number): ChQRound => ({ id: `r${number}-${total}`, playerId: 'p', number, total, toPar, date: '2026-10-01', course: null, holesPlayed: 18 });
  const base = {
    numRounds: 3,
    courses: [
      { round_number: 1, course_name: 'Finley GC', tee_id: 't1' },
      { round_number: 2, course_name: 'Hope Valley CC', tee_id: null },
    ],
    tees: new Map([['t1', { tee_name: 'Blue', total_par: 72 }]]),
    rounds: [round(2, 75, 4), round(2, 70, -1), round(3, 74, 2), round(3, 75, 4)],
  };
  it('takes the tee’s par, else the rounds’ agreed par, else none', () => {
    expect(adjustRoundPars({ ...base, unread: false })).toEqual([
      { number: 1, par: 72, from: 'tee', course: 'Finley GC', teeName: 'Blue' },
      { number: 2, par: 71, from: 'rounds', course: 'Hope Valley CC', teeName: null },
      { number: 3, par: null, from: null, course: null, teeName: null },
    ]);
  });
  it('with the courses or tees unread, every par is unknown', () => {
    expect(adjustRoundPars({ ...base, unread: true }).map((r) => r.par)).toEqual([null, null, null]);
  });
});
