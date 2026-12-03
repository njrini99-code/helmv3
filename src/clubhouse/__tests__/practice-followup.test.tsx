import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChPlanFollowUp } from '../data/practice-followup';
import { MakeupCards } from '../screens/practice/MakeupCard';
import { OwnWorkCheck } from '../screens/practice/OwnWorkCheck';
import { PlanFollowUp } from '../screens/practice/PlanFollowUp';

const done = vi.fn();
const complete = vi.fn();
const create = vi.fn();
const toast = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('@/app/golf/actions/practice-makeups', () => ({
  setOwnWorkDone: (...a: unknown[]) => done(...a),
  completePracticeMakeup: (...a: unknown[]) => complete(...a),
  createPracticeMakeup: (...a: unknown[]) => create(...a),
}));
vi.mock('../ui/Toast', () => ({ useToast: () => toast }));

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function close() {
    this.removeAttribute('open');
  };
});
beforeEach(() => {
  done.mockReset();
  complete.mockReset();
  create.mockReset();
  toast.mockReset();
});

describe('OwnWorkCheck (RULES F3)', () => {
  const items = [
    { blockId: 'o1', line: 'Wedges 50 to 90', done: true },
    { blockId: 'o2', line: 'Lag putts', done: false },
  ];

  it('counts what is done and marks a line through the action', async () => {
    done.mockResolvedValue({ success: true, doneAt: 'x' });
    render(<OwnWorkCheck planId="pl" items={items} />);
    expect(screen.getByText('1 of 2 done')).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Lag putts' }));
    await waitFor(() => expect(done).toHaveBeenCalledWith({ planId: 'pl', blockId: 'o2', done: true }));
    expect(screen.getByText('2 of 2 done')).toBeTruthy();
  });

  it('puts the check back and says so when the save fails (CH-17010)', async () => {
    done.mockResolvedValue({ success: false, error: 'Couldn’t mark it done. Try again.', code: 'CH-17010' });
    render(<OwnWorkCheck planId="pl" items={items} />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Lag putts' }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ tone: 'error', code: 'CH-17010' })));
    expect((screen.getByRole('checkbox', { name: 'Lag putts' }) as HTMLInputElement).checked).toBe(false);
    expect(screen.getByText('1 of 2 done')).toBeTruthy();
  });

  it('draws nothing with no own work', () => {
    const { container } = render(<OwnWorkCheck planId="pl" items={[]} />);
    expect(container.innerHTML).toBe('');
  });
});

describe('PlanFollowUp (RULES F3, F4)', () => {
  const data: ChPlanFollowUp = {
    planId: 'pl',
    ownWork: { done: 6, of: 8, notDone: [{ name: 'Owen Hart', done: 1, of: 2, overdue: true }] },
    makeups: [{ id: 'm1', name: 'Eli Brooks', due: 'due Fri', state: 'done' }, { id: 'm2', name: 'Lena Park', due: 'due Thu', state: 'open' }],
    players: [{ id: 'p1', name: 'Eli Brooks' }],
    today: '2026-12-01',
    lastDue: '2027-01-30',
  };

  it('shows the roll-up and who is not done', () => {
    render(<PlanFollowUp data={data} />);
    fireEvent.click(screen.getByRole('button', { name: 'Own work 6 of 8 done' }));
    expect(screen.getByText('Owen Hart')).toBeTruthy();
    expect(screen.getByText('Overdue')).toBeTruthy();
  });

  it('counts make-ups done and refuses to send without a due date', async () => {
    render(<PlanFollowUp data={data} />);
    fireEvent.click(screen.getByRole('button', { name: 'Make-ups 1 of 2 done' }));
    fireEvent.click(screen.getByRole('button', { name: 'Send make-up' }));
    await waitFor(() => expect(screen.getByText('Pick a due date.')).toBeTruthy());
    expect(create).not.toHaveBeenCalled();
  });
});

describe('MakeupCards (RULES F4)', () => {
  it('says when it is due, lists what to do, and marks it done', async () => {
    complete.mockResolvedValue({ success: true, completedAt: 'x' });
    render(<MakeupCards items={[{ id: 'mk', title: 'Make-up · Thursday', due: 'due Fri', overdue: false, done: false, minutes: 30, stops: [{ key: 'w', title: 'Warm-up', minutes: 30, place: 'Range', line: '' }] }]} />);
    expect(screen.getByText('Make-up · due Fri')).toBeTruthy();
    expect(screen.getByText('Warm-up')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Mark done' }));
    await waitFor(() => expect(complete).toHaveBeenCalledWith({ planId: 'mk', done: true }));
    await waitFor(() => expect(screen.getByText('Done')).toBeTruthy());
  });

  it('says so when marking fails (CH-17010)', async () => {
    complete.mockResolvedValue({ success: false, error: 'Couldn’t mark the make-up done. Try again.', code: 'CH-17010' });
    render(<MakeupCards items={[{ id: 'mk', title: 'Make-up · Thursday', due: 'due Fri', overdue: true, done: false, minutes: 30, stops: null }]} />);
    expect(screen.getByText('Overdue')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Mark done' }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ code: 'CH-17010' })));
  });
});
