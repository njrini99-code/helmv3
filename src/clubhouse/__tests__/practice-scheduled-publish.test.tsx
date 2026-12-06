import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PublishAtOption, ScheduledLine } from '../screens/practice/ScheduledPublish';

/** Scheduled publish (RULES F6): the confirm's Publish at option and the plan bar's "Publishes Tue 8:00 PM" with Cancel. */
const schedule = vi.fn();
const cancel = vi.fn();
const toast = vi.fn();
const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
vi.mock('@/app/golf/actions/practice-schedule', () => ({ schedulePracticePublish: (...a: unknown[]) => schedule(...a), cancelScheduledPublish: (...a: unknown[]) => cancel(...a) }));
vi.mock('../ui/Toast', () => ({ useToast: () => toast }));

const LA = 'America/Los_Angeles';
// Wednesday 2 Dec, 3:00 PM in Los Angeles.
const start = '2026-12-02T23:00:00Z';

beforeEach(() => {
  schedule.mockReset();
  cancel.mockReset();
  toast.mockReset();
  refresh.mockReset();
});

describe('PublishAtOption', () => {
  it('is a small option until opened, held with Publish (R9)', () => {
    render(<PublishAtOption planId="p1" start={start} zone={LA} publishAt={null} held onDone={vi.fn()} />);
    expect((screen.getByRole('button', { name: 'Publish at…' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('schedules 8:00 PM the night before, in the team’s zone, and says when', async () => {
    const done = vi.fn();
    schedule.mockResolvedValue({ success: true, publishAt: '2026-12-02T04:00:00.000Z' });
    render(<PublishAtOption planId="p1" start={start} zone={LA} publishAt={null} held={false} onDone={done} />);
    fireEvent.click(screen.getByRole('button', { name: 'Publish at…' }));
    fireEvent.click(screen.getByRole('button', { name: 'Schedule' }));
    await waitFor(() => expect(done).toHaveBeenCalled());
    expect(schedule).toHaveBeenCalledWith({ planId: 'p1', date: '2026-12-01', time: '20:00' });
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Publishes Tue 8:00 PM' }));
    expect(refresh).toHaveBeenCalled();
  });

  it('CH-17020: a refused schedule says why and stays open', async () => {
    schedule.mockResolvedValue({ success: false, error: 'Pick a time before practice starts.', code: 'CH-17020' });
    render(<PublishAtOption planId="p1" start={start} zone={LA} publishAt={null} held={false} onDone={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Publish at…' }));
    fireEvent.click(screen.getByRole('button', { name: 'Schedule' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('Pick a time before practice starts.');
    expect(alert.getAttribute('data-code')).toBe('CH-17020');
  });

  it('open, Schedule is the primary and the confirm is told, so it can hide Publish now', () => {
    const openChange = vi.fn();
    render(<PublishAtOption planId="p1" start={start} zone={LA} publishAt={null} held={false} onDone={vi.fn()} onOpenChange={openChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Publish at…' }));
    expect(openChange).toHaveBeenLastCalledWith(true);
    expect(screen.getByRole('button', { name: 'Schedule' }).className).toContain('ch-btn--primary');
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(openChange).toHaveBeenLastCalledWith(false);
  });

  it('shows the schedule already set', () => {
    render(<PublishAtOption planId="p1" start={start} zone={LA} publishAt="2026-12-02T04:00:00Z" held={false} onDone={vi.fn()} />);
    expect(screen.getByText('Scheduled: publishes Tue 8:00 PM.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Change time…' })).toBeTruthy();
  });
});

describe('ScheduledLine', () => {
  it('says when it publishes, and Cancel cancels', async () => {
    cancel.mockResolvedValue({ success: true });
    render(<ScheduledLine planId="p1" at="2026-12-02T04:00:00Z" zone={LA} />);
    expect(screen.getByText(/Publishes Tue 8:00 PM/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(cancel).toHaveBeenCalledWith({ planId: 'p1' });
  });

  it('CH-17020: a refused cancel says the publish still goes', async () => {
    cancel.mockResolvedValue({ success: false, error: 'Couldn’t cancel the scheduled publish. It still goes at its time.' });
    render(<ScheduledLine planId="p1" at="2026-12-02T04:00:00Z" zone={LA} />);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ tone: 'error', code: 'CH-17020' })));
    expect(refresh).not.toHaveBeenCalled();
  });
});
