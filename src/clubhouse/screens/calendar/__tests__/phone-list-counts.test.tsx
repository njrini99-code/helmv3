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
const phone = vi.hoisted(() => ({ on: false }));
vi.mock('../../../lib/use-phone', async (orig) => ({ ...(await orig<object>()), useChPhone: () => phone.on }));

import type { ChCalendarData } from '../../../data/calendar';
import type { ChCalEvent } from '../model';
import { Calendar } from '../Calendar';
import { ToastProvider } from '../../../ui/Toast';
import { PREVIEW_CALENDAR, PREVIEW_CALENDAR_PLAYER } from '../../../preview/fixtures-calendar';
import '../../../__tests__/dialog-polyfill';

afterEach(() => {
  cleanup();
  phone.on = false;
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

const DAY = '2026-10-16';
const ev = (id: string, over: Partial<ChCalEvent> = {}): ChCalEvent => ({
  id,
  type: 'practice',
  title: `Practice ${id}`,
  date: DAY,
  start: 15,
  end: 17,
  allDay: false,
  location: null,
  notes: null,
  recurring: null,
  people: ['jonah'],
  rsvp: {},
  rsvpRequired: false,
  owner: null,
  busyOnly: false,
  instructor: null,
  pattern: null,
  canEdit: false,
  cancelled: false,
  seriesId: null,
  startIso: `${DAY}T19:00:00Z`,
  span: null,
  ...over,
});

/**
 * Calendar tab scout (2026-12-03): on the phone, the List had no Reply badge (Accept since the owner's change, 2026-12-03) for a player where the Day row has one, and
 * the week strip's dots and the day's count counted cancelled events, which the desk's count leaves out.
 */
describe('Calendar on the phone: the List’s Accept and the counts', () => {
  it('a player’s List row says Accept while they haven’t accepted, as the Day row does', () => {
    phone.on = true;
    const owed = ev('owed', { title: 'Team dinner', type: 'meeting', rsvpRequired: true, rsvp: { jonah: 'pending' } });
    const answered = ev('answered', { title: 'Film session', type: 'meeting', start: 18, end: 19, rsvpRequired: true, rsvp: { jonah: 'accepted' } });
    mount({ ...PREVIEW_CALENDAR_PLAYER, view: 'agenda', anchor: DAY, events: [owed, answered] });
    // The List's own rows (CAL-2's To accept above them names the owed event too).
    const row = (title: string) => screen.getAllByText(title).map((t) => t.closest('button')!).find((b) => b.classList.contains('ch-ag__row'))!;
    expect(within(row('Team dinner')).getByText('Accept')).toBeTruthy();
    expect(within(row('Film session')).queryByText('Accept')).toBeNull();
  });

  it('a cancelled event is no dot on the strip and is not in the day’s event count', () => {
    phone.on = true;
    const events = [ev('on1'), ev('on2', { start: 18, end: 19 }), ev('off', { cancelled: true, start: 8, end: 9 })];
    const { container } = mount({ ...PREVIEW_CALENDAR, view: 'day', anchor: DAY, events });
    expect(container.querySelector('.ch-calm-dayk .ch-num')?.textContent).toBe('2 events · 1 cancelled');
    expect(container.querySelector(`button[data-date="${DAY}"]`)?.getAttribute('aria-label')).toMatch(/, 2 events/);
  });
});
