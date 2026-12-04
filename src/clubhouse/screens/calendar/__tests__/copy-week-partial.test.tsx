import { LazyMotion, domAnimation } from 'motion/react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../lib/haptics', () => ({ haptic: vi.fn() }));
vi.mock('../../../lib/track', () => ({ chReport: vi.fn(), chTrail: vi.fn(), chTagSession: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }) }));
const copyGolfEventsToNextWeek = vi.hoisted(() => vi.fn());
vi.mock('@/app/golf/actions/calendar-events', () => ({ copyGolfEventsToNextWeek }));

import { CopyWeekSheet } from '../copy-week';
import type { ChCalEvent } from '../model';
import { ToastProvider } from '../../../ui/Toast';
import '../../../__tests__/dialog-polyfill';

/**
 * CAL-3 (Codex review of #2777): when part of a copy fails, the open sheet stays on the week it copies from. The page
 * goes to the new week once the sheet closes, so its rows never turn into next week's and Publish retries the same copies.
 */
const WEEK = '2026-12-07';
const NEXT = '2026-12-14';
const practice = (id: string, date: string, title: string): ChCalEvent =>
  ({ id, title, type: 'practice', date, start: 15, end: 17, allDay: false, canEdit: true }) as unknown as ChCalEvent;
const EVENTS = [practice('11111111-1111-4111-8111-111111111111', '2026-12-08', 'Short game'), practice('22222222-2222-4222-8222-222222222222', '2026-12-10', 'Range work')];

function sheet() {
  const onDone = vi.fn();
  const onClose = vi.fn();
  render(
    <LazyMotion features={domAnimation}>
      <ToastProvider>
        <CopyWeekSheet open onClose={onClose} onDone={onDone} weekStart={WEEK} events={EVENTS} people={new Map()} range={{ from: WEEK, to: '2026-12-13' }} />
      </ToastProvider>
    </LazyMotion>,
  );
  return { onDone, onClose };
}

beforeEach(() => copyGolfEventsToNextWeek.mockReset());
afterEach(cleanup);

describe('Copy a week, partial failure', () => {
  it('a part that fails keeps the sheet on its week; the page goes to the new week when it closes', async () => {
    copyGolfEventsToNextWeek.mockResolvedValue({
      success: false,
      error: 'Range work didn’t publish.',
      data: {
        items: [
          { sourceId: EVENTS[0]!.id, status: 'published', eventId: 'c1' },
          { sourceId: EVENTS[1]!.id, status: 'failed', title: 'Range work', error: 'Its time could not be read.' },
        ],
      },
    });
    const { onDone, onClose } = sheet();
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Publish 2 events' })));
    expect(copyGolfEventsToNextWeek).toHaveBeenCalledWith({ fromWeek: WEEK, sourceIds: EVENTS.map((e) => e.id), notify: false });
    expect(onDone).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    // Still this week's rows, still ticked: Publish sends the same copies again.
    expect(screen.getByRole('button', { name: 'Publish 2 events' })).toBeTruthy();
    expect(screen.getByText('Short game')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledWith(NEXT);
  });

  it('a whole copy goes to the new week at once and closes', async () => {
    copyGolfEventsToNextWeek.mockResolvedValue({
      success: true,
      data: { items: EVENTS.map((e, i) => ({ sourceId: e.id, status: 'published', eventId: `c${i}` })) },
    });
    const { onDone, onClose } = sheet();
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Publish 2 events' })));
    expect(onDone).toHaveBeenCalledWith(NEXT);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('nothing published: no move, now or on close', async () => {
    copyGolfEventsToNextWeek.mockResolvedValue({ success: false, error: 'Couldn’t read this week’s events. Nothing was copied.' });
    const { onDone } = sheet();
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Publish 2 events' })));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onDone).not.toHaveBeenCalled();
  });
});
