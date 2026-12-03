import { LazyMotion, domAnimation } from 'motion/react';
import { cleanup, render, screen } from '@testing-library/react';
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

import type { ChCalendarData } from '../../../data/calendar';
import { replyCloseLine, replyClosesAt, type ChCalEvent } from '../model';
import { Calendar } from '../Calendar';
import { ToastProvider } from '../../../ui/Toast';
import { PREVIEW_CALENDAR_PLAYER } from '../../../preview/fixtures-calendar';
import '../../../__tests__/dialog-polyfill';

afterEach(cleanup);

const TZ = 'America/New_York';
const DAY = '2026-12-03';
const ev = (over: Partial<ChCalEvent> = {}): ChCalEvent => ({
  id: 'meet',
  type: 'meeting',
  title: 'Team meeting',
  date: DAY,
  start: 15.5,
  end: 17,
  allDay: false,
  location: 'Practice green',
  notes: 'Wedges inside 60 yards, then the up-and-down ladder.',
  recurring: null,
  people: ['jonah'],
  rsvp: {},
  rsvpRequired: true,
  owner: null,
  busyOnly: false,
  instructor: null,
  pattern: null,
  canEdit: false,
  cancelled: false,
  seriesId: null,
  // 3:30 PM Eastern on 3 December.
  startIso: '2026-12-03T20:30:00Z',
  span: null,
  ...over,
});

describe('CAL-4: when a player’s replies close, in words', () => {
  const now = { date: DAY, hour: 9 };
  it('a deadline the coach set reads “Reply by today, 12:00 PM”, and it is the earlier of the two', () => {
    const e = ev({ rsvpDeadline: '2026-12-03T17:00:00Z' });
    expect(replyClosesAt(e)).toEqual({ at: Date.parse('2026-12-03T17:00:00Z'), by: 'deadline' });
    expect(replyCloseLine(e, 'owed', now, TZ)).toBe('Reply by today, 12:00 PM');
    expect(replyCloseLine(e, 'answered', now, TZ)).toBe('You can change it until 12:00 PM today');
    expect(replyCloseLine(e, 'locked', { date: DAY, hour: 13 }, TZ)).toBe('Replies closed today at 12:00 PM.');
    // The 24-hour device clock writes the same instant its way.
    expect(replyCloseLine(e, 'owed', now, TZ, '24')).toBe('Reply by today, 12:00');
  });

  it('with no deadline, replies close when it starts (another day is named), never a countdown', () => {
    expect(replyCloseLine(ev(), 'owed', now, TZ)).toBe('Replies close when it starts, 3:30 PM');
    expect(replyCloseLine(ev(), 'owed', { date: '2026-12-02', hour: 9 }, TZ)).toBe('Replies close when it starts, tomorrow at 3:30 PM');
    expect(replyCloseLine(ev(), 'owed', { date: '2026-11-30', hour: 9 }, TZ)).toBe('Replies close when it starts, Thu 3 Dec at 3:30 PM');
    expect(replyCloseLine(ev(), 'locked', { date: DAY, hour: 16 }, TZ)).toBe('Replies closed when it started, today at 3:30 PM.');
    // A deadline after the start never extends it: the start's lock wins (the server's rule).
    expect(replyClosesAt(ev({ rsvpDeadline: '2026-12-04T17:00:00Z' }))?.by).toBe('start');
  });

  it('an all-day event closes a day after its stored midnight, as the server locks it, in the team’s zone', () => {
    const allDay = ev({ allDay: true, start: null, end: null, startIso: '2026-12-05T00:00:00Z' });
    expect(replyCloseLine(allDay, 'owed', now, TZ)).toBe('Replies close Sat 5 Dec at 7:00 PM');
  });
});

function mount(data: ChCalendarData, initialEvent: string) {
  return render(
    <LazyMotion features={domAnimation}>
      <ToastProvider>
        <div className="ch-root" data-ui="clubhouse">
          <Calendar frozen data={data} initialEvent={initialEvent} />
        </div>
      </ToastProvider>
    </LazyMotion>,
  );
}

const data = (e: ChCalEvent): ChCalendarData => ({ ...PREVIEW_CALENDAR_PLAYER, today: DAY, nowHour: 9, anchor: DAY, view: 'day', range: { from: '2026-11-29', to: '2026-12-12' }, timezone: TZ, events: [e] });

describe('CAL-4: the reply leads the event sheet while it is owed', () => {
  it('owed: “Your reply” comes before the time, the place and the notes, and says the deadline', () => {
    const { container } = mount(data(ev({ rsvpDeadline: '2026-12-03T17:00:00Z' })), 'meet');
    const panel = container.querySelector('.ch-in')!;
    const reply = panel.querySelector('.ch-in__reply')!;
    const facts = panel.querySelector('.ch-in__facts')!;
    expect(reply.compareDocumentPosition(facts) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText('Reply by today, 12:00 PM')).toBeTruthy();
  });

  it('answered: the reply goes back under the facts and says until when it can change', () => {
    const { container } = mount(data(ev({ rsvp: { jonah: 'accepted' } })), 'meet');
    const panel = container.querySelector('.ch-in')!;
    const reply = panel.querySelector('.ch-in__reply')!;
    const facts = panel.querySelector('.ch-in__facts')!;
    expect(facts.compareDocumentPosition(reply) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText('You can change it until 3:30 PM today')).toBeTruthy();
  });

  it('locked once it started: it says when replies closed, no longer “once an event starts”', () => {
    mount({ ...data(ev()), nowHour: 16 }, 'meet');
    expect(screen.getByText('Replies closed when it started, today at 3:30 PM.')).toBeTruthy();
  });
});
