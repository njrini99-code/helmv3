import { LazyMotion, domAnimation } from 'motion/react';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../lib/haptics', () => ({ haptic: vi.fn() }));
vi.mock('../../../lib/track', () => ({ chReport: vi.fn(), chTrail: vi.fn(), chTagSession: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }), redirect: vi.fn() }));
vi.mock('../../../lib/track-server', () => ({ chLogServer: vi.fn() }));
vi.mock('@/lib/auth/session', () => ({ getGolfSessionProfile: vi.fn() }));
vi.mock('../../../routes/team', () => ({ resolveClubhouseTeam: vi.fn() }));
const ok = vi.hoisted(() => vi.fn(() => Promise.resolve({ success: true, data: [] })));
vi.mock('@/app/golf/actions/calendar-events', () => ({ createGolfEvent: ok, updateGolfEvent: ok, deleteGolfEvent: ok, respondToEvent: ok }));
vi.mock('@/app/golf/actions/calendar-blocked-time', () => ({ addCoachBlockedTime: ok, deleteCoachBlockedTime: ok }));
vi.mock('@/app/golf/actions/recurring-events', () => ({ createRecurringEvent: ok, deleteRecurringEvent: ok, editRecurringEvent: ok }));
vi.mock('@/app/golf/actions/calendar-feeds', () => ({ getCalendarFeeds: ok, createCalendarFeed: ok, regenerateCalendarFeed: ok, deleteCalendarFeed: ok }));
vi.mock('@/app/golf/actions/event-documents', () => ({ getEventDocuments: ok, attachDocumentToEvent: ok, detachDocumentFromEvent: ok }));
vi.mock('@/app/golf/actions/documents', () => ({ getDocuments: ok }));
vi.mock('@/app/golf/actions/attendance', () => ({ getAttendanceReport: ok, markAttendance: ok }));
vi.mock('@/app/golf/actions/travel', () => ({ getItineraryForEvent: () => Promise.resolve({ success: true, data: null }) }));
vi.mock('../../../lib/use-phone', async (orig) => ({ ...(await orig<object>()), useChPhone: () => true }));

import type { ChCalendarData } from '../../../data/calendar';
import { onDeck, type ChCalEvent } from '../model';
import { clearTallies, reportTally, tallyKey } from '../attendance-tally';
import { Calendar } from '../Calendar';
import { ToastProvider } from '../../../ui/Toast';
import { PREVIEW_CALENDAR, PREVIEW_CALENDAR_PLAYER } from '../../../preview/fixtures-calendar';
import '../../../__tests__/dialog-polyfill';

afterEach(() => {
  cleanup();
  clearTallies();
});

const DAY = '2026-12-03';
const ev = (id: string, over: Partial<ChCalEvent> = {}): ChCalEvent => ({
  id,
  type: 'practice',
  title: `Practice ${id}`,
  date: DAY,
  start: 15.5,
  end: 17,
  allDay: false,
  location: 'Practice green',
  notes: null,
  recurring: null,
  people: Array.from({ length: 12 }, (_, i) => `p${i}`),
  rsvp: {},
  rsvpRequired: false,
  owner: null,
  busyOnly: false,
  instructor: null,
  pattern: null,
  canEdit: true,
  cancelled: false,
  seriesId: null,
  startIso: '2026-12-03T20:30:00Z',
  span: null,
  ...over,
});

describe('CAL-5: which event leads a coach’s today', () => {
  const at = (hour: number) => ({ date: DAY, hour });
  it('on now, then starting within 30 minutes, then ended within 2 hours and unsettled', () => {
    expect(onDeck([ev('a')], at(15.6))).toEqual({ id: 'a', date: DAY, phase: 'now' });
    expect(onDeck([ev('a')], at(15.1))).toEqual({ id: 'a', date: DAY, phase: 'next' });
    expect(onDeck([ev('a')], at(14.9))).toBeNull();
    expect(onDeck([ev('a')], at(18.5))).toEqual({ id: 'a', date: DAY, phase: 'ended' });
    expect(onDeck([ev('a')], at(19.1))).toBeNull();
    expect(onDeck([ev('a')], at(18.5), () => true)).toBeNull();
    // Live beats ended.
    expect(onDeck([ev('a', { start: 13, end: 14 }), ev('b')], at(15.6))?.id).toBe('b');
  });

  it('never a cancelled event, a class, busy time, a trip, one with no invitees, all day, or another day', () => {
    for (const over of [{ cancelled: true }, { type: 'class' as const }, { type: 'busy' as const }, { trip: { id: 't', leaves: null, returns: null } }, { people: [] }, { allDay: true, start: null, end: null }, { date: '2026-12-04' }]) {
      expect(onDeck([ev('a', over)], at(15.6))).toBeNull();
    }
  });
});

function tree(data: ChCalendarData) {
  return (
    <LazyMotion features={domAnimation}>
      <ToastProvider>
        <div className="ch-root" data-ui="clubhouse">
          <Calendar frozen data={data} />
        </div>
      </ToastProvider>
    </LazyMotion>
  );
}
const coachData = (events: ChCalEvent[], nowHour = 15.6): ChCalendarData => ({ ...PREVIEW_CALENDAR, today: DAY, nowHour, anchor: DAY, view: 'day', range: { from: '2026-11-29', to: '2026-12-12' }, events });

describe('CAL-5 on the phone', () => {
  it('a card leads the day: Now, the event, “12 invited”, and Take attendance opens the Attendance panel', async () => {
    const user = userEvent.setup();
    const { container } = render(tree(coachData([ev('a')])));
    const deck = container.querySelector('.ch-calm-deck')!;
    expect(deck.querySelector('.ch-calm-deck__phase')!.textContent).toBe('Now');
    expect(deck.querySelector('.ch-calm-deck__title')!.textContent).toBe('Practice a');
    expect(deck.textContent).toContain('12 invited');
    expect(deck.textContent).not.toContain('marked');
    // The card sits above the day's rows, which keep theirs.
    expect(deck.compareDocumentPosition(container.querySelector('.ch-calm-agenda')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Take attendance' }));
    await waitFor(() => expect(screen.getAllByRole('heading', { name: 'Attendance' }).length).toBeGreaterThan(0));
    // The panel's read (a preview's is empty) gives the card its counts.
    await waitFor(() => expect(container.querySelector('.ch-calm-deck')!.textContent).toContain('12 invited · 0 marked'));
  });

  it('counts come from the panel’s read; settled, it quiets, and after the event it leaves', () => {
    const view = render(tree(coachData([ev('a')])));
    act(() => reportTally(tallyKey('a', DAY), { invited: 12, marked: 3, here: 3 }));
    expect(document.querySelector('.ch-calm-deck')!.textContent).toContain('12 invited · 3 marked');
    act(() => reportTally(tallyKey('a', DAY), { invited: 12, marked: 12, here: 11 }));
    expect(document.querySelector('.ch-calm-deck.is-settled')!.textContent).toContain('12 marked · 11 here');
    expect(screen.queryByRole('button', { name: 'Take attendance' })).toBeNull();
    view.rerender(tree(coachData([ev('a')], 18)));
    expect(document.querySelector('.ch-calm-deck')).toBeNull();
  });

  it('a player gets no card', () => {
    render(tree({ ...PREVIEW_CALENDAR_PLAYER, today: DAY, nowHour: 15.6, anchor: DAY, view: 'day', range: { from: '2026-11-29', to: '2026-12-12' }, events: [ev('a', { people: ['jonah'] })] }));
    expect(document.querySelector('.ch-calm-deck')).toBeNull();
  });
});
