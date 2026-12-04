/**
 * CAL-3 (owner pick, 2026-12-03): copyGolfEventsToNextWeek. Bridge IDs 60185 (copy a week), 60809 (the server's rules:
 * coach only, own team, plain events of that week) and 60691 (a part that fails names what didn't publish).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeSupabase } from '@/test/fixtures/fake-supabase';

let fake: unknown;
let afterCalls: Array<() => unknown>;

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn(async () => fake) }));
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: vi.fn(() => fake) }));
vi.mock('next/server', () => ({ after: vi.fn((cb: () => unknown) => void afterCalls.push(cb)) }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), updateTag: vi.fn() }));
vi.mock('@/lib/server-error-logger', () => ({ logServerError: vi.fn(async () => {}), logServerException: vi.fn(async () => {}), logServerEvent: vi.fn(async () => {}) }));
const fanOut = vi.hoisted(() => vi.fn(async () => {}));
vi.mock('@/lib/calendar/fan-out', () => ({ fanOutEventInvitation: fanOut, fanOutEventCancelled: vi.fn(async () => {}) }));

import { copyGolfEventsToNextWeek } from '../calendar-events';
import { copyKey } from '@/lib/calendar/copy-week';

type Row = Record<string, unknown>;
// Player ids are UUIDs, as createGolfEvent's attendeeIds require.
const P1 = 'aaaaaaaa-0000-4000-8000-000000000001';
const P2 = 'aaaaaaaa-0000-4000-8000-000000000002';
const P9 = 'aaaaaaaa-0000-4000-8000-000000000009';
const ID = {
  practice: '11111111-1111-4111-8111-111111111111',
  allDay: '22222222-2222-4222-8222-222222222222',
  round: '33333333-3333-4333-8333-333333333333',
  cancelled: '44444444-4444-4444-8444-444444444444',
  seriesDay: '55555555-5555-4555-8555-555555555555',
  otherTeam: '66666666-6666-4666-8666-666666666666',
  nextWeek: '77777777-7777-4777-8777-777777777777',
  broken: '88888888-8888-4888-8888-888888888888',
};
const WEEK = '2026-10-25';

function tables(): Record<string, Row[]> {
  const ev = (id: string, over: Row = {}): Row => ({
    id,
    team_id: 'team-1',
    title: 'Short game',
    event_type: 'practice',
    // Tue 27 Oct, 3:30 to 5 PM EDT.
    start_time: '2026-10-27T19:30:00+00:00',
    end_time: '2026-10-27T21:00:00+00:00',
    all_day: false,
    location: 'Range',
    course_id: null,
    description: 'Wedges',
    requires_rsvp: false,
    rsvp_deadline: null,
    max_attendees: null,
    status: 'confirmed',
    recurrence_rule: null,
    parent_event_id: null,
    created_by: 'coach-1',
    ...over,
  });
  return {
    organizations: [{ id: 'org-1' }],
    golf_teams: [{ id: 'team-1', organization_id: 'org-1', created_at: '2025-01-01' }],
    golf_team_settings: [{ team_id: 'team-1', timezone: 'America/New_York' }],
    golf_coaches: [{ id: 'coach-1', user_id: 'u-coach', organization_id: 'org-1' }],
    golf_players: [
      { id: P1, user_id: 'u-p1', first_name: 'Priya', last_name: 'Shah' },
      { id: P2, user_id: 'u-p2', first_name: 'Jonah', last_name: 'Reed' },
      { id: P9, user_id: 'u-p9', first_name: 'Left', last_name: 'Team' },
    ],
    golf_team_members: [
      { id: 'm-1', team_id: 'team-1', player_id: P1, status: 'active' },
      { id: 'm-2', team_id: 'team-1', player_id: P2, status: 'active' },
      { id: 'm-9', team_id: 'team-1', player_id: P9, status: 'inactive' },
    ],
    golf_events: [
      ev(ID.practice),
      // Thu 29 Oct, all day, replies on with a deadline.
      ev(ID.allDay, { title: 'Film day', event_type: 'other', all_day: true, start_time: '2026-10-29T00:00:00+00:00', end_time: '2026-10-29T00:00:00+00:00', requires_rsvp: true, rsvp_deadline: '2026-10-28T22:00:00+00:00' }),
      ev(ID.round, { title: 'Invitational R1', event_type: 'tournament' }),
      ev(ID.cancelled, { title: 'Lift', status: 'cancelled' }),
      ev(ID.seriesDay, { title: 'Weekly film', parent_event_id: 'series-1' }),
      ev(ID.otherTeam, { team_id: 'team-2', title: 'Theirs' }),
      ev(ID.nextWeek, { title: 'Later', start_time: '2026-11-03T19:30:00+00:00', end_time: '2026-11-03T21:00:00+00:00' }),
      ev(ID.broken, { title: 'Broken' }),
    ],
    golf_event_attendance: [
      { id: 'a-1', event_id: ID.practice, player_id: P1, status: 'accepted', notified_at: '2026-10-20T12:00:00Z' },
      { id: 'a-2', event_id: ID.practice, player_id: P2, status: 'pending', notified_at: '2026-10-20T12:00:00Z' },
      // A player who has left the team: not invited to the copy.
      { id: 'a-9', event_id: ID.practice, player_id: P9, status: 'pending', notified_at: '2026-10-20T12:00:00Z' },
      // A teammate's own reply to the open all-day event is not an invitation.
      { id: 'a-3', event_id: ID.allDay, player_id: P2, status: 'accepted', notified_at: null },
    ],
    golf_calendar_notifications: [],
  };
}

/** The fake has no primary key or failing writes: an insert whose id is taken answers 23505, and "Broken" is refused. */
function install(userId: string, t: Record<string, Row[]>) {
  const real = createFakeSupabase({ user: { id: userId }, tables: t });
  fake = {
    ...real,
    from: (table: string) => {
      const b = real.from(table);
      if (table !== 'golf_events') return b;
      return {
        ...b,
        insert: (payload: Row) => {
          const refuse = (code: string) => {
            const n: Record<string, unknown> = {};
            Object.assign(n, { select: () => n, single: async () => ({ data: null, error: { code, message: code } }) });
            return n;
          };
          if (payload.title === 'Broken') return refuse('42501');
          if (t.golf_events!.some((e) => e.id === payload.id)) return refuse('23505');
          return (b as { insert: (p: unknown) => unknown }).insert(payload);
        },
      };
    },
  };
  return t;
}

const copies = (t: Record<string, Row[]>) => t.golf_events!.filter((e) => String(e.start_time) >= '2026-11-01' && e.title !== 'Later');

beforeEach(() => {
  vi.clearAllMocks();
  afterCalls = [];
});

describe('copyGolfEventsToNextWeek (CAL-3, 60185)', () => {
  it('copies the plain events a week on, keeps their wall-clock times across DST, drops departed players and tells no one', async () => {
    const t = install('u-coach', tables());
    const r = await copyGolfEventsToNextWeek({ fromWeek: WEEK, sourceIds: [ID.practice, ID.allDay, ID.round, ID.cancelled, ID.seriesDay, ID.otherTeam, ID.nextWeek] });
    expect(r, JSON.stringify(r)).toMatchObject({ success: true });
    const items = r.data!.items;
    expect(items.map((i) => [i.sourceId, i.status, 'reason' in i ? i.reason : undefined])).toEqual([
      [ID.practice, 'published', undefined],
      [ID.allDay, 'published', undefined],
      [ID.round, 'skipped', 'not-copyable'],
      [ID.cancelled, 'skipped', 'cancelled'],
      [ID.seriesDay, 'skipped', 'series'],
      [ID.otherTeam, 'skipped', 'not-found'],
      [ID.nextWeek, 'skipped', 'outside-week'],
    ]);
    const made = copies(t);
    expect(made).toHaveLength(2);
    const practice = made.find((e) => e.title === 'Short game')!;
    expect(practice.id).toBe(copyKey('team-1', ID.practice, '2026-11-03'));
    // 3:30 PM EST on Tue 3 Nov is 20:30Z (it was 19:30Z under EDT).
    expect(Date.parse(String(practice.start_time))).toBe(Date.parse('2026-11-03T20:30:00Z'));
    expect(Date.parse(String(practice.end_time))).toBe(Date.parse('2026-11-03T22:00:00Z'));
    expect(practice).toMatchObject({ event_type: 'practice', location: 'Range', description: 'Wedges', status: 'confirmed', team_id: 'team-1', created_by: 'coach-1' });
    const film = made.find((e) => e.title === 'Film day')!;
    expect(film).toMatchObject({ all_day: true, start_time: '2026-11-05T00:00:00+00:00', requires_rsvp: true });
    // 6 PM EDT on Wed 28 Oct moves to 6 PM EST on Wed 4 Nov (23:00Z): the deadline keeps its wall-clock time too.
    expect(Date.parse(String(film.rsvp_deadline))).toBe(Date.parse('2026-11-04T23:00:00Z'));
    // Invitees: the coach's invitations on today's roster. Replies are not copied: every row starts pending.
    const att = t.golf_event_attendance!.filter((a) => a.event_id === practice.id);
    expect(att.map((a) => a.player_id).sort()).toEqual([P1, P2].sort());
    expect(att.every((a) => a.status === 'pending')).toBe(true);
    expect(t.golf_event_attendance!.filter((a) => a.event_id === film.id)).toHaveLength(0);
    // Nobody is told: no fan-out was queued.
    expect(afterCalls).toHaveLength(0);
    expect(fanOut).not.toHaveBeenCalled();
  });

  it('is safe to repeat: the same copy twice adds nothing', async () => {
    const t = install('u-coach', tables());
    await copyGolfEventsToNextWeek({ fromWeek: WEEK, sourceIds: [ID.practice] });
    const again = await copyGolfEventsToNextWeek({ fromWeek: WEEK, sourceIds: [ID.practice] });
    expect(again.success).toBe(true);
    expect(again.data!.items[0]).toMatchObject({ status: 'published', eventId: copyKey('team-1', ID.practice, '2026-11-03') });
    expect(copies(t)).toHaveLength(1);
  });

  it('tells players only when the coach chooses to, and then only for events that ask for replies', async () => {
    const seed = tables();
    seed.golf_events!.push({ ...seed.golf_events![0]!, id: ID.broken.replace(/8/g, '9'), title: 'Team meeting', event_type: 'meeting', requires_rsvp: true });
    seed.golf_event_attendance!.push({ id: 'a-4', event_id: ID.broken.replace(/8/g, '9'), player_id: P1, status: 'pending', notified_at: '2026-10-20T12:00:00Z' });
    install('u-coach', seed);
    await copyGolfEventsToNextWeek({ fromWeek: WEEK, sourceIds: [ID.practice, ID.broken.replace(/8/g, '9')], notify: true });
    for (const cb of afterCalls) await cb();
    const told = (fanOut.mock.calls as unknown as Array<[{ title: string; inviteeIds: Set<string> }]>).map(([p]) => [p.title, [...p.inviteeIds]]);
    // Short game has replies off: its fan-out has no one to tell. The meeting asks for replies: its invitee is told.
    expect(told).toEqual([
      ['Short game', []],
      ['Team meeting', [P1]],
    ]);
  });

  it('60809: a player can’t copy, and a coach never copies another team’s event', async () => {
    const t = install('u-p1', tables());
    const r = await copyGolfEventsToNextWeek({ fromWeek: WEEK, sourceIds: [ID.practice] });
    expect(r).toMatchObject({ success: false, error: 'Only coaches can create team events' });
    expect(copies(t)).toHaveLength(0);
    const t2 = install('u-coach', tables());
    const r2 = await copyGolfEventsToNextWeek({ fromWeek: WEEK, sourceIds: [ID.otherTeam] });
    expect(r2.data!.items[0]).toMatchObject({ status: 'skipped', reason: 'not-found' });
    expect(copies(t2)).toHaveLength(0);
  });

  it('a failed read of the coach is not "not a coach": it says nothing was copied and logs the failure', async () => {
    const t = install('u-coach', tables());
    const ok = fake as { from: (table: string) => unknown };
    const failing = () => {
      const q: Record<string, unknown> = {};
      Object.assign(q, { select: () => q, eq: () => q, maybeSingle: async () => ({ data: null, error: { code: '57014', message: 'canceling statement due to statement timeout' } }) });
      return q;
    };
    fake = { ...ok, from: (table: string) => (table === 'golf_coaches' ? failing() : ok.from(table)) };
    const r = await copyGolfEventsToNextWeek({ fromWeek: WEEK, sourceIds: [ID.practice] });
    expect(r).toMatchObject({ success: false, error: 'Couldn’t check your coach account. Nothing was copied.' });
    const { logServerError } = await import('@/lib/server-error-logger');
    expect(logServerError).toHaveBeenCalledWith(expect.stringContaining('coach read failed'), expect.objectContaining({ action: 'golf.copyGolfEventsToNextWeek.coach' }), 'error');
    expect(copies(t)).toHaveLength(0);
  });

  it('60691: a part that fails says which events didn’t publish and keeps the rest', async () => {
    const t = install('u-coach', tables());
    const r = await copyGolfEventsToNextWeek({ fromWeek: WEEK, sourceIds: [ID.practice, ID.broken] });
    expect(r.success).toBe(false);
    expect(r).toMatchObject({ error: 'Broken didn’t publish. The rest did.' });
    expect(r.data!.items.map((i) => i.status)).toEqual(['published', 'failed']);
    expect(copies(t).map((e) => e.title)).toEqual(['Short game']);
  });

  it('refuses an empty or oversized request before reading anything', async () => {
    install('u-coach', tables());
    expect((await copyGolfEventsToNextWeek({ fromWeek: WEEK, sourceIds: [] })).success).toBe(false);
    const many = Array.from({ length: 61 }, (_, i) => `${String(i).padStart(8, '0')}-1111-4111-8111-111111111111`);
    expect((await copyGolfEventsToNextWeek({ fromWeek: WEEK, sourceIds: many })).success).toBe(false);
  });
});
