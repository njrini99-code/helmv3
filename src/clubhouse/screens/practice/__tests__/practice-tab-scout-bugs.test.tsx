import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ScoredDrill } from '@/lib/golf/practice-scores';
import { PP_PLAN_PART } from '../../../preview/fixtures-practice-plan';
import type { ChPlayerPracticeHome } from '../../../data/practice-home-shape';

/** The Practice tab scout's bugs (2026-12-03), each pinned where it was found. */
const record = vi.fn();
const save = vi.fn();
const publish = vi.fn();
vi.mock('@/app/golf/actions/practice-scores', () => ({ recordDrillScore: (...a: unknown[]) => record(...a), clearDrillScore: vi.fn(), setDrillScoreFormat: vi.fn() }));
vi.mock('@/app/golf/actions/practice-plans', () => ({ savePracticePlan: (...a: unknown[]) => save(...a), recordPracticePlanOpen: vi.fn() }));
vi.mock('@/app/golf/actions/practice-publish', () => ({ publishPracticePlan: (...a: unknown[]) => publish(...a) }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }), usePathname: () => '/golf/dashboard/practice', useSearchParams: () => new URLSearchParams() }));
vi.mock('../../../ui/Toast', () => ({ useToast: () => vi.fn() }));
vi.mock('../../../lib/haptics', () => ({ haptic: vi.fn(), hapticScrub: vi.fn() }));
vi.mock('../../../lib/use-phone', () => ({ useChPhone: () => true, CH_PHONE_QUERY: '(max-width: 820px)' }));

import { currentBlockIndex, PlanRun, shiftBody, shiftOffered } from '../PlanRun';
import { PlayerPracticeHome } from '../PlayerPracticeHome';
import { PlayerScores, RunScores, shown } from '../ScoreEntry';

const MIN = 60_000;
const MAKES: ScoredDrill = { blockId: 'b1', drillId: 'd1', name: 'Six-footers', format: { type: 'makes', attempts: 10 }, outcomes: [] };

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function close() {
    this.removeAttribute('open');
  };
});
beforeEach(() => {
  record.mockReset().mockResolvedValue({ success: true, id: 'new' });
  save.mockReset().mockResolvedValue({ success: true, version: 4 });
  publish.mockReset().mockResolvedValue({ success: true });
});
afterEach(() => {
  vi.useRealTimers();
});

describe('1. a score starts blank, and nothing entered never saves as a zero', () => {
  const players = [
    { id: 'p1', name: 'Sofia Reyes' },
    { id: 'p2', name: 'Eli Brooks' },
  ];
  it('Run: the first player and the next one both start blank, with Save held', async () => {
    render(<RunScores planId="plan" blockId="b1" drills={[MAKES]} results={[]} players={players} />);
    const input = () => screen.getByRole('textbox', { name: /Score for/ }) as HTMLInputElement;
    expect(input().value).toBe('');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(record).not.toHaveBeenCalled();
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
    // A real zero, typed, still saves.
    fireEvent.change(input(), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(record).toHaveBeenCalledWith(expect.objectContaining({ playerId: 'p1', value: 0 })));
    // The next player is picked, and their score starts blank too, not at 0.
    await waitFor(() => expect(screen.getByRole('button', { name: /Eli/ }).getAttribute('aria-pressed')).toBe('true'));
    expect(input().value).toBe('');
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
  });
  it('Run: picking a player without a score shows blank; one with a score shows it', () => {
    render(<RunScores planId="plan" blockId="b1" drills={[MAKES]} results={[{ id: 'r1', planId: 'plan', blockId: 'b1', drillId: 'd1', playerId: 'p2', format: 'makes', value: 7, attempts: 10, enteredAt: '2026-12-03T20:00:00Z' }]} players={players} />);
    fireEvent.click(screen.getByRole('button', { name: /Eli/ }));
    expect((screen.getByRole('textbox', { name: /Score for Eli/ }) as HTMLInputElement).value).toBe('7');
    fireEvent.click(screen.getByRole('button', { name: /Sofia/ }));
    expect((screen.getByRole('textbox', { name: /Score for Sofia/ }) as HTMLInputElement).value).toBe('');
  });
  it('+ from blank is 1', () => {
    render(<RunScores planId="plan" blockId="b1" drills={[MAKES]} results={[]} players={players} />);
    const input = screen.getByRole('textbox', { name: /Score for Sofia/ }) as HTMLInputElement;
    fireEvent.click(screen.getByRole('button', { name: 'One more' }));
    expect(input.value).toBe('1');
  });
  it('a player’s own score starts blank, with Save held until they enter one', () => {
    render(<PlayerScores planId="plan" playerId="me" drills={[MAKES]} results={[]} />);
    expect((screen.getByRole('textbox', { name: 'Your score for Six-footers' }) as HTMLInputElement).value).toBe('');
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(record).not.toHaveBeenCalled();
  });
  it('the rule itself', () => {
    expect(shown(undefined)).toBe('');
    expect(shown({ value: 0 })).toBe('0');
  });
});

describe('2. two players with the same first name are told apart on the chips', () => {
  it('a last initial where first names collide, first names elsewhere', () => {
    const players = [
      { id: 'p1', name: 'Jake Miller' },
      { id: 'p2', name: 'Jake Torres' },
      { id: 'p3', name: 'Ava Lee' },
    ];
    render(<RunScores planId="plan" blockId="b1" drills={[MAKES]} results={[]} players={players} />);
    const chips = [...screen.getByRole('group', { name: 'Player' }).querySelectorAll('button')].map((b) => b.textContent);
    expect(chips).toEqual(['Jake M.', 'Jake T.', 'Ava']);
  });
});

describe('3 and 4. Shift: labels say what it does, and it is never offered before the start', () => {
  const body = PP_PLAN_PART.draft.body;
  const total = body.variants.main.blocks.reduce((n, b) => n + b.len, 0);
  const now = Date.now();
  const props = { planId: 'p1', title: 'Plan', version: 3, body, zone: 'America/New_York', serverNow: now };

  it('both buttons are labelled for the shift they make', () => {
    render(<PlanRun {...props} start={new Date(now - 35 * MIN)} />);
    const group = screen.getByRole('group', { name: 'Shift the rest of practice' });
    expect([...group.querySelectorAll('button')].map((b) => b.getAttribute('aria-label'))).toEqual(['Shift the rest 5 min earlier', 'Shift the rest 5 min later']);
  });
  it('before the start, the block "under way" would be the first one, so Shift is not offered', () => {
    const start = new Date(now + 10 * MIN);
    // The trap: 10 minutes before the start the block a shift would grow is Warm-up.
    expect(currentBlockIndex(body, start, now)).toBe(0);
    expect(shiftOffered('before', now, start, total)).toBe(false);
    render(<PlanRun {...props} start={start} />);
    expect(document.querySelector('[data-ch="run-before"]')).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'Shift the rest of practice' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Shift the rest/ })).toBeNull();
  });
  it('live, it is offered, and shifts the block that was under way when its button was pressed', async () => {
    const start = new Date(now - 35 * MIN);
    expect(shiftOffered('live', now, start, total)).toBe(true);
    render(<PlanRun {...props} start={start} />);
    const index = currentBlockIndex(body, start, now);
    fireEvent.click(screen.getByRole('button', { name: 'Shift the rest 5 min later' }));
    fireEvent.click(screen.getByRole('button', { name: 'Move', hidden: true }));
    await waitFor(() => expect(save).toHaveBeenCalled());
    const blocks = (save.mock.calls[0]![0] as { body: typeof body }).body.variants.main.blocks;
    expect(index).toBeGreaterThan(0);
    expect(blocks).toEqual(shiftBody(body, index, 5).variants.main.blocks);
    expect(blocks[0]!.len).toBe(body.variants.main.blocks[0]!.len);
  });
});

describe('5. the player’s Now and Next move with the clock', () => {
  const at = new Date('2026-12-03T19:00:00Z').getTime();
  const stop = (i: number, place: string) => ({ time: `${i}`, place, line: '', startsAt: at + i * 20 * MIN, endsAt: at + (i + 1) * 20 * MIN });
  const data: ChPlayerPracticeHome = {
    // As the page loaded: the first stop is on now.
    next: { planHref: '/p', title: 'Thursday', when: '2:00 to 3:20', context: 'Thursday', stops: [{ ...stop(0, 'Range'), now: true }, { ...stop(1, 'Green'), next: true }, stop(2, 'Bunker'), stop(3, 'Course')] },
    week: [],
    upcoming: [],
    past: [],
  };
  it('advances a stop when the clock passes the end of the one on now', () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    vi.setSystemTime(at + 5 * MIN);
    render(<PlayerPracticeHome data={data} />);
    const current = () => document.querySelector('[aria-label="Your stops"] [aria-current="step"] .pl')?.textContent;
    expect(current()).toBe('Range');
    act(() => {
      vi.setSystemTime(at + 21 * MIN);
      vi.advanceTimersByTime(60_000);
    });
    expect(current()).toBe('Green');
    const stops = [...document.querySelectorAll('[aria-label="Your stops"] .stop')];
    expect(stops[0]!.querySelector('.pl')?.textContent).toBe('Green');
    expect(stops[1]!.querySelector('.nx')?.textContent).toBe('Next');
  });
});
