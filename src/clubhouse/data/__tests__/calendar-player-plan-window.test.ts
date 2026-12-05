import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Codex review of PR #2710: a player's Plan rows come from `golf_practice_plan_player_live`, which returns at most 200 live plans.
 * Read without the calendar's window, those 200 were the team's newest, so a month further back lost its Plan links while its
 * practices still showed. The loader now passes the events read's own bounds, and the function (windowed by migration
 * 20261203090000) counts only the practices that overlap them before its cap (pgTAP: golf_practice_plan_player_view.sql, section 8).
 * Until that migration is applied, production has only the team-only signature: the windowed call is PGRST202 and the loader
 * reads the team-only call instead, as it did before the window.
 */

const logServer = vi.hoisted(() => vi.fn());
vi.mock('../../lib/track-server', () => ({ chLogServer: logServer }));
const tables = vi.hoisted(() => ({ current: {} as import('../../__tests__/supabase-fake').ChFakeTables }));
vi.mock('@/lib/supabase/server', async () => (await import('../../__tests__/supabase-fake')).fakeServer(tables));

import { loadCalendar } from '../calendar';

const practice = (id: string, start: string, end: string) => ({
  id,
  title: `Practice ${id}`,
  event_type: 'practice',
  start_time: start,
  end_time: end,
  location: 'Range',
  description: null,
  status: 'confirmed',
  all_day: false,
  recurrence_rule: null,
  parent_event_id: null,
  requires_rsvp: false,
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-20T15:00:00Z'));
  logServer.mockClear();
});
afterEach(() => vi.useRealTimers());

describe('Calendar · a player’s Plan rows in an older month', () => {
  it('asks for the live plans of the window it shows, the same bounds as its events read, and marks those practices', async () => {
    const eventFilters: Array<Array<[string, unknown[]]>> = [];
    const planArgs: unknown[] = [];
    tables.current = {
      golf_team_settings: { data: { timezone: 'America/New_York' } },
      golf_teams: { data: { name: 'Varsity' } },
      golf_team_members: { data: [] },
      golf_events: (filters) => {
        eventFilters.push(filters);
        return { data: [practice('e-march', '2026-03-10T19:00:00Z', '2026-03-10T21:00:00Z')] };
      },
      'rpc:golf_practice_plan_player_live': (filters) => {
        planArgs.push(filters[0]?.[1][0]);
        return { data: [{ plan_id: 'pl-march', version: 1, title: 'Tuesday', kind: 'event', event_id: 'e-march', body: null, published_at: '2026-03-01T12:00:00Z' }] };
      },
    };

    const d = await loadCalendar({ role: 'player', teamId: 't1', viewerPlayerId: 'p2', coachId: null, view: 'month', date: '2026-03-10' });

    // The events read's window: it starts before `lt start_time`, and overlaps from the `or` filter's lower bound.
    const read = eventFilters.find((f) => f.some(([k]) => k === 'range'))!;
    const before = read.find(([k, a]) => k === 'lt' && a[0] === 'start_time')![1][1] as string;
    const overlap = read.find(([k]) => k === 'or')![1][0] as string;
    expect(planArgs).toEqual([{ p_team_id: 't1', p_from: overlap.match(/^end_time\.gte\.(.+),start_time\.gte\./)![1], p_to: before }]);
    // A window in March, nowhere near the team's newest plans.
    expect(before < '2026-06-01' && before > '2026-03-10').toBe(true);
    expect(d.plansError).toBe(false);
    expect(d.events.find((e) => e.id === 'e-march')?.plan).toEqual({ id: 'pl-march', state: 'published' });
  });
});

describe('Calendar · a player’s Plan rows before the window migration is applied', () => {
  const base = (planLive: import('../../__tests__/supabase-fake').ChFakeTables[string]) => {
    tables.current = {
      golf_team_settings: { data: { timezone: 'America/New_York' } },
      golf_teams: { data: { name: 'Varsity' } },
      golf_team_members: { data: [] },
      golf_events: { data: [practice('e-nov', '2026-11-24T19:00:00Z', '2026-11-24T21:00:00Z')] },
      'rpc:golf_practice_plan_player_live': planLive,
    };
  };
  const load = () => loadCalendar({ role: 'player', teamId: 't1', viewerPlayerId: 'p2', coachId: null, view: 'month', date: '2026-11-24' });
  const plan = { plan_id: 'pl-nov', version: 1, title: 'Tuesday', kind: 'event', event_id: 'e-nov', body: null, published_at: '2026-11-20T12:00:00Z' };

  it('reads the team-only call when the windowed one is not on the database yet (PGRST202), and still marks the practice', async () => {
    const planArgs: Array<Record<string, unknown>> = [];
    base((filters) => {
      const args = filters[0]?.[1][0] as Record<string, unknown>;
      planArgs.push(args);
      // Production before 20261203090000: golf_practice_plan_player_live(uuid) only, so a call naming p_from / p_to is not found.
      return 'p_from' in args ? { error: { code: 'PGRST202', message: 'Could not find the function public.golf_practice_plan_player_live(p_from, p_team_id, p_to)' } } : { data: [plan] };
    });

    const d = await load();

    expect(planArgs).toHaveLength(2);
    expect(Object.keys(planArgs[0] ?? {}).sort()).toEqual(['p_from', 'p_team_id', 'p_to']);
    expect(planArgs[1]).toEqual({ p_team_id: 't1' });
    expect(d.plansError).toBe(false);
    expect(logServer).not.toHaveBeenCalledWith('calendar', 'eventPlans', expect.anything(), 'calendar');
    expect(d.events.find((e) => e.id === 'e-nov')?.plan).toEqual({ id: 'pl-nov', state: 'published' });
  });

  it('leaves the Plan row off, with no error, when neither call is on the database', async () => {
    let calls = 0;
    base(() => {
      calls += 1;
      return { error: { code: 'PGRST202', message: 'Could not find the function public.golf_practice_plan_player_live' } };
    });

    const d = await load();

    expect(calls).toBe(2);
    expect(d.plansError).toBe(false);
    const e = d.events.find((x) => x.id === 'e-nov');
    expect(e?.plan).toBeUndefined();
    expect(e).not.toHaveProperty('planFailed');
  });

  it('does not retry any other failure: the windowed call failing otherwise is a failed plan read, as before', async () => {
    let calls = 0;
    base(() => {
      calls += 1;
      return { error: { code: 'XX000', message: 'boom' } };
    });

    const d = await load();

    expect(calls).toBe(1);
    expect(d.plansError).toBe(true);
    expect(d.events.find((e) => e.id === 'e-nov')).toMatchObject({ planFailed: true });
  });
});
