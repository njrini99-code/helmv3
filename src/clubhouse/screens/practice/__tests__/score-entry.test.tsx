import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DrillResult, ScoredDrill } from '@/lib/golf/practice-scores';

const record = vi.fn();
const clear = vi.fn();
const toast = vi.fn();
vi.mock('@/app/golf/actions/practice-scores', () => ({ recordDrillScore: (...a: unknown[]) => record(...a), clearDrillScore: (...a: unknown[]) => clear(...a), setDrillScoreFormat: vi.fn() }));
vi.mock('../../../ui/Toast', () => ({ useToast: () => toast }));
vi.mock('../../../lib/use-refresh', () => ({ useRefresh: () => ({ refresh: vi.fn() }) }));

import { PlayerScores, RunScores } from '../ScoreEntry';
import { draftOf, formatOfDraft } from '../ScoreFormatField';

const MAKES: ScoredDrill = { blockId: 'b1', drillId: 'd1', name: 'Six-footers', format: { type: 'makes', attempts: 10, best: 'Team best 9 of 10' }, outcomes: [] };
const POINTS: ScoredDrill = { blockId: 'b2', drillId: 'd2', name: 'Lag putting', format: { type: 'points' }, outcomes: [{ label: 'Holed', points: 3 }, { label: '3-putt', points: -1 }] };
const PLAYERS = [
  { id: 'p1', name: 'Sofia Reyes' },
  { id: 'p2', name: 'Eli Brooks' },
  { id: 'p3', name: 'Maya Chen' },
];
const result = (playerId: string, value: number, over: Partial<DrillResult> = {}): DrillResult => ({ id: `r-${playerId}`, planId: 'plan', blockId: 'b1', drillId: 'd1', playerId, format: 'makes', value, attempts: 10, enteredAt: '2026-11-20T20:00:00Z', ...over });

beforeEach(() => {
  record.mockReset().mockResolvedValue({ success: true, id: 'new' });
  clear.mockReset().mockResolvedValue({ success: true });
  toast.mockReset();
});

describe('Run: a coach enters scores for the block under way', () => {
  it('shows only the drills of the block under way, and nothing between scored blocks', () => {
    const { container, rerender } = render(<RunScores planId="plan" blockId="b1" drills={[MAKES, POINTS]} results={[]} players={PLAYERS} />);
    expect(screen.getByText('Six-footers')).toBeTruthy();
    expect(screen.queryByText('Lag putting')).toBeNull();
    rerender(<RunScores planId="plan" blockId="b9" drills={[MAKES, POINTS]} results={[]} players={PLAYERS} />);
    expect(container.innerHTML).toBe('');
  });
  it('starts on the first player without a score, saves, and moves to the next one', async () => {
    render(<RunScores planId="plan" blockId="b1" drills={[MAKES]} results={[result('p1', 9)]} players={PLAYERS} />);
    expect(screen.getByText('1 of 3 in')).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Eli/ }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'One more' }));
    fireEvent.click(screen.getByRole('button', { name: 'One more' }));
    fireEvent.click(screen.getByRole('button', { name: /^Save( |$)/ }));
    await waitFor(() => expect(record).toHaveBeenCalledWith({ planId: 'plan', blockId: 'b1', drillId: 'd1', playerId: 'p2', value: 2 }));
    await waitFor(() => expect(screen.getByRole('button', { name: /^Maya/ }).getAttribute('aria-pressed')).toBe('true'));
    expect(screen.getByText('2 of 3 in')).toBeTruthy();
  });
  it('keeps the value inside the format and holds Save on a value out of range', () => {
    render(<RunScores planId="plan" blockId="b1" drills={[MAKES]} results={[]} players={PLAYERS} />);
    const input = screen.getByRole('textbox', { name: /Score for Sofia/ }) as HTMLInputElement;
    fireEvent.click(screen.getByRole('button', { name: 'One less' }));
    expect(input.value).toBe('0');
    fireEvent.change(input, { target: { value: '12' } });
    expect(screen.getByText('Makes are 0 to 10.')).toBeTruthy();
    expect((screen.getByRole('button', { name: /^Save( |$)/ }) as HTMLButtonElement).disabled).toBe(true);
  });
  it('says a refusal and moves nobody on', async () => {
    record.mockResolvedValueOnce({ success: false, error: 'That player isn’t on the team.' });
    render(<RunScores planId="plan" blockId="b1" drills={[MAKES]} results={[]} players={PLAYERS} />);
    fireEvent.click(screen.getByRole('button', { name: 'One more' }));
    fireEvent.click(screen.getByRole('button', { name: /^Save( |$)/ }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith({ tone: 'error', title: 'That player isn’t on the team.' }));
    expect(screen.getByRole('button', { name: /^Sofia/ }).getAttribute('aria-pressed')).toBe('true');
  });
  it('a points drill offers its outcomes as quick adds', () => {
    render(<RunScores planId="plan" blockId="b2" drills={[POINTS]} results={[]} players={PLAYERS} />);
    fireEvent.click(screen.getByRole('button', { name: 'Holed +3' }));
    fireEvent.click(screen.getByRole('button', { name: 'Holed +3' }));
    fireEvent.click(screen.getByRole('button', { name: '3-putt -1' }));
    expect((screen.getByRole('textbox', { name: /Score for Sofia/ }) as HTMLInputElement).value).toBe('5');
  });
});

describe('a player’s own scores', () => {
  it('shows their own last few for the drill, and saves their own score', async () => {
    render(<PlayerScores planId="plan" playerId="me" drills={[MAKES]} results={[result('me', 6, { planId: 'older' }), result('me', 8, { planId: 'old' })]} />);
    expect(screen.getByText('Last: 6/10 · 8/10')).toBeTruthy();
    expect(screen.getByText('Only you and your coaches see your scores.')).toBeTruthy();
    fireEvent.change(screen.getByRole('textbox', { name: 'Your score for Six-footers' }), { target: { value: '7' } });
    fireEvent.click(screen.getByRole('button', { name: /^Save( |$)/ }));
    await waitFor(() => expect(record).toHaveBeenCalledWith({ planId: 'plan', blockId: 'b1', drillId: 'd1', playerId: 'me', value: 7 }));
    await waitFor(() => expect(screen.getByText('Saved')).toBeTruthy());
  });
  it('a plan with no scored drill draws nothing', () => {
    const { container } = render(<PlayerScores planId="plan" playerId="me" drills={[]} results={[]} />);
    expect(container.innerHTML).toBe('');
  });
});

describe('the score format editor', () => {
  it('round-trips a format and refuses attempts out of range', () => {
    expect(formatOfDraft(draftOf({ type: 'makes', attempts: 10, best: 'Team best 9' }))).toEqual({ format: { type: 'makes', attempts: 10, best: 'Team best 9' } });
    expect(formatOfDraft(draftOf(null))).toEqual({ format: null });
    expect(formatOfDraft({ type: 'makes', attempts: '0', best: '' })).toEqual({ error: 'Attempts are 1 to 100.' });
    expect(formatOfDraft({ type: 'makes', attempts: 'ten', best: '' })).toEqual({ error: 'Attempts are 1 to 100.' });
    expect(formatOfDraft({ type: 'points', attempts: '10', best: '  ' })).toEqual({ format: { type: 'points' } });
  });
});
