import { LazyMotion, domAnimation } from 'motion/react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../lib/haptics', () => ({ haptic: vi.fn() }));
vi.mock('../../../lib/track', () => ({ chReport: vi.fn(), chTrail: vi.fn(), chTagSession: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }), redirect: vi.fn() }));
vi.mock('../../../lib/track-server', () => ({ chLogServer: vi.fn() }));
vi.mock('@/lib/auth/session', () => ({ getGolfSessionProfile: vi.fn() }));
vi.mock('../../../routes/team', () => ({ resolveClubhouseTeam: vi.fn() }));
const ok = vi.hoisted(() => vi.fn(() => Promise.resolve({ success: true, data: [] })));
const create = vi.hoisted(() => vi.fn(() => Promise.resolve({ success: true, data: [] })));
vi.mock('@/app/golf/actions/calendar-events', () => ({ createGolfEvent: create, updateGolfEvent: ok, deleteGolfEvent: ok, respondToEvent: ok }));
vi.mock('@/app/golf/actions/calendar-blocked-time', () => ({ addCoachBlockedTime: ok, deleteCoachBlockedTime: ok }));
vi.mock('@/app/golf/actions/recurring-events', () => ({ createRecurringEvent: ok, deleteRecurringEvent: ok, editRecurringEvent: ok }));
vi.mock('@/app/golf/actions/calendar-feeds', () => ({ getCalendarFeeds: ok, createCalendarFeed: ok, regenerateCalendarFeed: ok, deleteCalendarFeed: ok }));
vi.mock('@/app/golf/actions/event-documents', () => ({ getEventDocuments: ok, attachDocumentToEvent: ok, detachDocumentFromEvent: ok }));
vi.mock('@/app/golf/actions/documents', () => ({ getDocuments: ok }));
vi.mock('@/app/golf/actions/attendance', () => ({ getAttendanceReport: ok, markAttendance: ok }));
vi.mock('@/app/golf/actions/travel', () => ({ getItineraryForEvent: () => Promise.resolve({ success: true, data: null }) }));
vi.mock('../../../lib/use-phone', async (orig) => ({ ...(await orig<object>()), useChPhone: () => false }));

import type { ChCalendarData } from '../../../data/calendar';
import { CAL_HH } from '../model';
import { drawnWindow } from '../use-draw-create';
import { Calendar } from '../Calendar';
import { ToastProvider } from '../../../ui/Toast';
import { PREVIEW_CALENDAR, PREVIEW_CALENDAR_PLAYER } from '../../../preview/fixtures-calendar';
import '../../../__tests__/dialog-polyfill';

afterEach(cleanup);

describe('CAL-8: the drawn window', () => {
  const b = { from: 6, to: 21 };
  it('snaps to 15 minutes, is at least 15 minutes, draws upwards too, and stays on the grid', () => {
    expect(drawnWindow(13.1, 14.4, b)).toEqual([13, 14.5]);
    expect(drawnWindow(13, 13.05, b)).toEqual([13, 13.25]);
    expect(drawnWindow(14.6, 13.1, b)).toEqual([13, 14.5]);
    expect(drawnWindow(20.5, 23, b)).toEqual([20.5, 21]);
  });
});

const DAY = '2026-12-03';
function mount(data: ChCalendarData) {
  return render(
    <LazyMotion features={domAnimation}>
      <ToastProvider>
        <div className="ch-root" data-ui="clubhouse">
          <Calendar frozen data={{ ...data, today: DAY, nowHour: 9, anchor: DAY, view: 'week', range: { from: '2026-11-29', to: '2026-12-12' }, events: [] }} />
        </div>
      </ToastProvider>
    </LazyMotion>,
  );
}
const col = (c: HTMLElement, d: string) => c.querySelector(`.ch-wk__col[data-date="${d}"]`) as HTMLElement;
const from = (c: HTMLElement) => Number((c.querySelector('.ch-wk__grid') as HTMLElement).dataset.from);
const y = (c: HTMLElement, h: number) => (h - from(c)) * CAL_HH;

describe('CAL-8 on the desk week', () => {
  it('a drag down empty time draws a dashed window and, let go, opens New event on that day and window; nothing is written', async () => {
    const { container } = mount(PREVIEW_CALENDAR);
    const c = col(container, '2026-12-04');
    fireEvent.pointerDown(c, { button: 0, pointerType: 'mouse', clientY: y(container, 13) });
    fireEvent.pointerMove(c, { pointerType: 'mouse', clientY: y(container, 14.5) });
    const block = c.querySelector('.ch-wk__draw')!;
    expect(block.textContent).toBe('1:00 – 2:30 PM');
    fireEvent.pointerUp(c, { pointerType: 'mouse', clientY: y(container, 14.5) });
    expect(c.querySelector('.ch-wk__draw')).toBeNull();
    const dialog = await screen.findByRole('dialog', { name: 'New event' });
    expect(dialog.textContent).toMatch(/1:00/);
    expect(dialog.textContent).toMatch(/2:30/);
    expect(create).not.toHaveBeenCalled();
  });

  it('a plain click opens nothing, and Escape cancels a drag', () => {
    const { container } = mount(PREVIEW_CALENDAR);
    const c = col(container, '2026-12-04');
    fireEvent.pointerDown(c, { button: 0, pointerType: 'mouse', clientY: y(container, 13) });
    fireEvent.pointerUp(c, { pointerType: 'mouse', clientY: y(container, 13) });
    expect(screen.queryByRole('dialog', { name: 'New event' })).toBeNull();
    fireEvent.pointerDown(c, { button: 0, pointerType: 'mouse', clientY: y(container, 13) });
    fireEvent.pointerMove(c, { pointerType: 'mouse', clientY: y(container, 15) });
    expect(c.querySelector('.ch-wk__draw')).not.toBeNull();
    act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
    expect(c.querySelector('.ch-wk__draw')).toBeNull();
    fireEvent.pointerUp(c, { pointerType: 'mouse', clientY: y(container, 15) });
    expect(screen.queryByRole('dialog', { name: 'New event' })).toBeNull();
  });

  it('touch keeps today’s behaviour, and a player’s grid draws nothing', () => {
    const { container, unmount } = mount(PREVIEW_CALENDAR);
    const c = col(container, '2026-12-04');
    fireEvent.pointerDown(c, { button: 0, pointerType: 'touch', clientY: y(container, 13) });
    fireEvent.pointerMove(c, { pointerType: 'touch', clientY: y(container, 15) });
    expect(c.querySelector('.ch-wk__draw')).toBeNull();
    unmount();
    const p = mount(PREVIEW_CALENDAR_PLAYER);
    const pc = col(p.container, '2026-12-04');
    fireEvent.pointerDown(pc, { button: 0, pointerType: 'mouse', clientY: y(p.container, 13) });
    fireEvent.pointerMove(pc, { pointerType: 'mouse', clientY: y(p.container, 15) });
    expect(pc.querySelector('.ch-wk__draw')).toBeNull();
  });
});
