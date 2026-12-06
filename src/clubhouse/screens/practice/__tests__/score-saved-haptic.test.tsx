import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ScoredDrill } from '@/lib/golf/practice-scores';

/**
 * A saved drill score answers with one success haptic (motion audit 2026-12-03), except the save that lands as practice ends:
 * PlanRun's finish says success for that moment, so the two never stack.
 */
const record = vi.fn();
const haptics = vi.hoisted(() => ({ haptic: vi.fn(), hapticScrub: vi.fn() }));
vi.mock('@/app/golf/actions/practice-scores', () => ({ recordDrillScore: (...a: unknown[]) => record(...a), clearDrillScore: vi.fn(), setDrillScoreFormat: vi.fn() }));
vi.mock('../../../ui/Toast', () => ({ useToast: () => vi.fn() }));
vi.mock('../../../lib/haptics', () => haptics);

import { PlayerScores, RunScores, savedFeelsSuccess } from '../ScoreEntry';

const MAKES: ScoredDrill = { blockId: 'b1', drillId: 'd1', name: 'Six-footers', format: { type: 'makes', attempts: 10, best: 'Team best 9 of 10' }, outcomes: [] };
const PLAYERS = [
  { id: 'p1', name: 'Sofia Reyes' },
  { id: 'p2', name: 'Eli Brooks' },
];
const successes = () => haptics.haptic.mock.calls.filter(([k]) => k === 'success').length;

beforeEach(() => {
  record.mockReset().mockResolvedValue({ success: true, id: 'new' });
  haptics.haptic.mockClear();
});

describe('a saved drill score', () => {
  it('in Run, during practice: one success haptic', async () => {
    render(<RunScores planId="plan" blockId="b1" drills={[MAKES]} results={[]} players={PLAYERS} endsAt={Date.now() + 30 * 60_000} />);
    // A score starts blank and Save waits for one (tab scout 2026-12-03): enter a 1 first.
    fireEvent.click(screen.getByRole('button', { name: 'One more' }));
    fireEvent.click(screen.getByRole('button', { name: /^Save( |$)/ }));
    await waitFor(() => expect(record).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(successes()).toBe(1));
  });

  it('in Run, the save that lands as practice ends: no haptic of its own (PlanRun’s finish says it)', async () => {
    let land: (v: unknown) => void = () => {};
    record.mockReturnValue(new Promise((r) => (land = r)));
    const endsAt = Date.now() + 50;
    render(<RunScores planId="plan" blockId="b1" drills={[MAKES]} results={[]} players={PLAYERS} endsAt={endsAt} />);
    // A score starts blank and Save waits for one (tab scout 2026-12-03): enter a 1 first.
    fireEvent.click(screen.getByRole('button', { name: 'One more' }));
    fireEvent.click(screen.getByRole('button', { name: /^Save( |$)/ }));
    await waitFor(() => expect(record).toHaveBeenCalledTimes(1));
    await new Promise((r) => setTimeout(r, 80));
    land({ success: true, id: 'late' });
    await waitFor(() => expect(screen.getByText('1 of 2 in')).toBeTruthy());
    expect(successes()).toBe(0);
  });

  it('a save that comes back after Run has gone (practice ended and Run unmounted) is silent too', async () => {
    let land: (v: unknown) => void = () => {};
    record.mockReturnValue(new Promise((r) => (land = r)));
    const { unmount } = render(<RunScores planId="plan" blockId="b1" drills={[MAKES]} results={[]} players={PLAYERS} endsAt={Date.now() + 30 * 60_000} />);
    // A score starts blank and Save waits for one (tab scout 2026-12-03): enter a 1 first.
    fireEvent.click(screen.getByRole('button', { name: 'One more' }));
    fireEvent.click(screen.getByRole('button', { name: /^Save( |$)/ }));
    await waitFor(() => expect(record).toHaveBeenCalledTimes(1));
    unmount();
    land({ success: true, id: 'gone' });
    await new Promise((r) => setTimeout(r, 0));
    expect(successes()).toBe(0);
  });

  it('a failed save is not a success', async () => {
    record.mockResolvedValue({ success: false, error: 'No' });
    render(<RunScores planId="plan" blockId="b1" drills={[MAKES]} results={[]} players={PLAYERS} endsAt={Date.now() + 30 * 60_000} />);
    // A score starts blank and Save waits for one (tab scout 2026-12-03): enter a 1 first.
    fireEvent.click(screen.getByRole('button', { name: 'One more' }));
    fireEvent.click(screen.getByRole('button', { name: /^Save( |$)/ }));
    await waitFor(() => expect(record).toHaveBeenCalledTimes(1));
    await new Promise((r) => setTimeout(r, 0));
    expect(successes()).toBe(0);
  });

  it('a player saving their own: one success haptic', async () => {
    render(<PlayerScores planId="plan" playerId="me" drills={[MAKES]} results={[]} />);
    // A score starts blank and Save waits for one (tab scout 2026-12-03): enter a 1 first.
    fireEvent.click(screen.getByRole('button', { name: 'One more' }));
    fireEvent.click(screen.getByRole('button', { name: /^Save( |$)/ }));
    await waitFor(() => expect(successes()).toBe(1));
  });

  it('the rule itself', () => {
    expect(savedFeelsSuccess(true, undefined)).toBe(true);
    expect(savedFeelsSuccess(true, 1000, 999)).toBe(true);
    expect(savedFeelsSuccess(true, 1000, 1000)).toBe(false);
    expect(savedFeelsSuccess(false, 1000, 10)).toBe(false);
  });
});
