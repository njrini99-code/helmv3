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
// Messages is built for the coach, so Nudge has somewhere to go.
vi.mock('../../../shell/nav', async (orig) => ({ ...(await orig<object>()), rebuiltHref: (href: string) => href }));

import type { ChCalendarData } from '../../../data/calendar';
import type { ChCalEvent, ChCalPerson } from '../model';
import { Calendar } from '../Calendar';
import { nudgeTargets } from '../peek';
import { ToastProvider } from '../../../ui/Toast';
import { PREVIEW_CALENDAR } from '../../../preview/fixtures-calendar';
import '../../../__tests__/dialog-polyfill';

afterEach(cleanup);

const DAY = '2026-12-03';
const people: ChCalPerson[] = [
  { id: 'ava', name: 'Ava Brooks', year: 'Jr' },
  { id: 'cole', name: 'Cole Bennett', year: 'So' },
  { id: 'ella', name: 'Ella Park', year: 'Sr' },
  { id: 'jonah', name: 'Jonah Reyes', year: 'Fr' },
  { id: 'lena', name: 'Lena Ortiz', year: 'Jr' },
];
const ev = (over: Partial<ChCalEvent> = {}): ChCalEvent => ({
  id: 'meet',
  type: 'meeting',
  title: 'Team meeting',
  date: DAY,
  start: 18.25,
  end: 18.75,
  allDay: false,
  location: 'Clubhouse',
  notes: null,
  recurring: null,
  // `gone` has left the team: no roster row.
  people: ['ella', 'cole', 'ava', 'jonah', 'lena', 'gone'],
  rsvp: { ava: 'accepted', ella: 'accepted', jonah: 'maybe' },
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

function mount(e: ChCalEvent) {
  const data: ChCalendarData = { ...PREVIEW_CALENDAR, today: DAY, nowHour: 9, anchor: DAY, view: 'day', range: { from: '2026-11-29', to: '2026-12-12' }, people, events: [e] };
  return render(
    <LazyMotion features={domAnimation}>
      <ToastProvider>
        <div className="ch-root" data-ui="clubhouse">
          <Calendar frozen data={data} initialEvent="meet" />
        </div>
      </ToastProvider>
    </LazyMotion>,
  );
}

const names = (sec: Element) => [...sec.querySelectorAll('.ch-in__person > span:nth-child(2)')].map((n) => n.textContent);

describe('CAL-7 with the owner’s accept: Responses list who hasn’t accepted first, with Nudge, and no breakdown', () => {
  it('groups Not accepted, Accepted, and an older Maybe plainly last, alphabetical inside each, with counts', () => {
    const { container } = mount(ev());
    const groups = [...container.querySelectorAll('.ch-in__grp')];
    expect(groups.map((g) => g.querySelector('h3')!.textContent)).toEqual(['Not accepted · 3', 'Accepted · 2', 'Answered before · 1']);
    expect(names(groups[0]!)).toEqual(['Cole Bennett', 'Lena Ortiz', 'Former member']);
    expect(names(groups[1]!)).toEqual(['Ava Brooks', 'Ella Park']);
    // The older answer keeps its own word on its row; nobody else carries a badge.
    expect(groups[2]!.querySelector('.ch-in__person')!.textContent).toMatch(/Maybe$/);
    expect(groups[0]!.querySelector('.ch-badge')).toBeNull();
    // The tiles: Accepted, Not accepted, and the older answers apart; no Going / Maybe / Can't tiles.
    expect([...container.querySelectorAll('.ch-in__resp dt')].map((d) => d.textContent)).toEqual(['Accepted', 'Not accepted', 'Answered before']);
  });

  it('Nudge sits at the head of Not accepted, for the players still on the team only', () => {
    const { container } = mount(ev());
    const first = container.querySelector('.ch-in__grp')!;
    const link = within(first as HTMLElement).getByRole('link', { name: 'Nudge 2' });
    expect(link.getAttribute('href')).toMatch(/^\/golf\/dashboard\/messages/);
    const map = new Map(people.map((p) => [p.id, p]));
    expect(nudgeTargets(ev(), map)).toEqual(['cole', 'lena']);
    // One to chase is named.
    expect(nudgeTargets(ev({ rsvp: { ava: 'accepted', ella: 'accepted', jonah: 'maybe', lena: 'declined', gone: 'accepted' } }), map)).toEqual(['cole']);
  });

  it('an invite list without replies stays one alphabetical list, with no Nudge', () => {
    const { container } = mount(ev({ rsvpRequired: false }));
    expect(container.querySelector('.ch-in__grp')).toBeNull();
    expect(screen.queryByRole('link', { name: /^Nudge/ })).toBeNull();
    expect(screen.getByText('Invited')).toBeTruthy();
  });
});
