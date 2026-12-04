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
const phone = vi.hoisted(() => ({ on: false }));
vi.mock('../../../lib/use-phone', async (orig) => ({ ...(await orig<object>()), useChPhone: () => phone.on }));

import type { ChCalendarData } from '../../../data/calendar';
import { repliesOut, type ChCalEvent } from '../model';
import { Calendar } from '../Calendar';
import { ToastProvider } from '../../../ui/Toast';
import { PREVIEW_CALENDAR } from '../../../preview/fixtures-calendar';
import '../../../__tests__/dialog-polyfill';

afterEach(() => {
  cleanup();
  phone.on = false;
});

const DAY = '2026-12-03';
const ev = (id: string, over: Partial<ChCalEvent> = {}): ChCalEvent => ({
  id,
  type: 'meeting',
  title: `Meeting ${id}`,
  date: DAY,
  start: 18.25,
  end: 18.75,
  allDay: false,
  location: 'Clubhouse',
  notes: null,
  recurring: null,
  people: ['a', 'b', 'c', 'd', 'e'],
  rsvp: { a: 'accepted' },
  rsvpRequired: true,
  owner: null,
  busyOnly: false,
  instructor: null,
  pattern: null,
  canEdit: true,
  cancelled: false,
  seriesId: null,
  startIso: '2026-12-03T23:15:00Z',
  span: null,
  ...over,
});

describe('CAL-6: replies still out on a coach’s row', () => {
  const now = { date: DAY, hour: 9 };
  it('counts the invited who haven’t answered, only while replies are asked for and still open', () => {
    expect(repliesOut(ev('m'), now)).toBe(4);
    expect(repliesOut(ev('m', { rsvpRequired: false }), now)).toBe(0);
    expect(repliesOut(ev('m', { cancelled: true }), now)).toBe(0);
    // Started: no more replies come, so none are "out".
    expect(repliesOut(ev('m'), { date: DAY, hour: 19 })).toBe(0);
    // Past a deadline the coach set.
    expect(repliesOut(ev('m', { rsvpDeadline: '2026-12-03T14:00:00Z' }), { ...now, ms: Date.parse('2026-12-03T15:00:00Z') })).toBe(0);
    expect(repliesOut(ev('m', { rsvp: { a: 'accepted', b: 'maybe', c: 'declined', d: 'accepted', e: 'accepted' } }), now)).toBe(0);
  });
});

function mount(data: ChCalendarData) {
  return render(
    <LazyMotion features={domAnimation}>
      <ToastProvider>
        <div className="ch-root" data-ui="clubhouse">
          <Calendar frozen data={data} />
        </div>
      </ToastProvider>
    </LazyMotion>,
  );
}

const coachData = (events: ChCalEvent[], over: Partial<ChCalendarData> = {}): ChCalendarData => ({ ...PREVIEW_CALENDAR, today: DAY, nowHour: 9, anchor: DAY, view: 'day', range: { from: '2026-11-29', to: '2026-12-12' }, events, ...over });

describe('CAL-6 on the phone: Day and List', () => {
  it('the Day row ends with “4 to reply” in amber on its day, and says it in words for VoiceOver', () => {
    phone.on = true;
    const { container } = mount(coachData([ev('m'), ev('n', { title: 'No replies asked', rsvpRequired: false, start: 15, end: 16 })]));
    const row = screen.getByText('Meeting m').closest('button')!;
    const out = row.querySelector('.ch-calm-ev__out')!;
    expect(out.textContent).toBe('4 to reply');
    expect(out.classList.contains('is-due')).toBe(true);
    expect(row.querySelector('.ch-sr-only')!.textContent).toMatch(/, 4 replies still out$/);
    expect(screen.getByText('No replies asked').closest('button')!.querySelector('.ch-calm-ev__out')).toBeNull();
    expect(container.querySelectorAll('.ch-calm-ev__out')).toHaveLength(1);
  });

  it('a later day reads it in tertiary ink, not amber', () => {
    phone.on = true;
    mount(coachData([ev('later', { date: '2026-12-04', startIso: '2026-12-04T23:15:00Z' })], { anchor: '2026-12-04' }));
    const out = screen.getByText('Meeting later').closest('button')!.querySelector('.ch-calm-ev__out')!;
    expect(out.classList.contains('is-due')).toBe(false);
  });

  it('the List row carries the same figure', () => {
    phone.on = true;
    mount(coachData([ev('m')], { view: 'agenda' }));
    const row = screen.getByText('Meeting m').closest('button')!;
    expect(row.querySelector('.ch-ag__out')!.textContent).toBe('4 to reply4 replies still out');
  });

  it('a failed replies read shows no figure (CH-6205: unknown, not zero)', () => {
    phone.on = true;
    const { container } = mount(coachData([ev('m')], { rsvpError: true }));
    expect(container.querySelector('.ch-calm-ev__out')).toBeNull();
  });
});
