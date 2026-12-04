import { LazyMotion, domAnimation } from 'motion/react';
import { cleanup, render, screen, within } from '@testing-library/react';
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
import type { ChCalEvent } from '../model';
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

// Owner, 2026-12-03: "RSVP for an event isn't important, just put accept or acknowledge." CAL-4 keeps the owed action
// first in the sheet, but it is one Accept, with no Going / Maybe / Can't and no line about when replies close.
describe('CAL-4 with the owner’s accept: Accept leads the event sheet while it is owed', () => {
  it('owed: Accept comes before the time, the place and the notes, as one button, with no deadline line', () => {
    const { container } = mount(data(ev({ rsvpDeadline: '2026-12-03T17:00:00Z' })), 'meet');
    const panel = container.querySelector('.ch-in')!;
    const reply = panel.querySelector('.ch-in__reply') as HTMLElement;
    const facts = panel.querySelector('.ch-in__facts')!;
    expect(reply.compareDocumentPosition(facts) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(reply).getByRole('button', { name: 'Accept' })).toBeTruthy();
    expect(within(reply).queryByRole('radiogroup')).toBeNull();
    expect(reply.textContent).not.toMatch(/Going|Maybe|Can’t|Reply by|Replies close|until/);
  });

  it('accepted: it reads Accepted under the facts, with nothing to press', () => {
    const { container } = mount(data(ev({ rsvp: { jonah: 'accepted' } })), 'meet');
    const panel = container.querySelector('.ch-in')!;
    const reply = panel.querySelector('.ch-in__reply') as HTMLElement;
    const facts = panel.querySelector('.ch-in__facts')!;
    expect(facts.compareDocumentPosition(reply) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(reply.textContent).toBe('Accepted');
    expect(within(reply).queryByRole('button')).toBeNull();
  });

  it('once it started and not accepted: it says so plainly, with no button and no time', () => {
    const { container } = mount({ ...data(ev()), nowHour: 16 }, 'meet');
    const reply = container.querySelector('.ch-in__reply') as HTMLElement;
    expect(reply.textContent).toBe('Not accepted');
    expect(screen.queryByRole('button', { name: 'Accept' })).toBeNull();
  });
});
