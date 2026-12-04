import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

/**
 * Calendar audit 2026-12-03: the iCal feed reads an all-day event's days the way the app does (F7), calls a scheduled or
 * completed event CONFIRMED (F17) and filters the qualifier feed on the real type 'qualifier' (F18).
 */

vi.mock('@/lib/server-error-logger', () => ({
  logServerError: vi.fn(async () => {}),
  logServerException: vi.fn(async () => {}),
  logServerEvent: vi.fn(async () => {}),
}));

const NOW = Date.parse('2026-10-14T18:40:00Z');
const row = (id: string, over: Record<string, unknown>) => ({
  id,
  title: id,
  description: null,
  location: null,
  event_type: 'practice',
  start_time: '2026-10-15T17:00:00Z',
  end_time: null,
  all_day: false,
  status: 'confirmed',
  change: null,
  ...over,
});
const EVENTS: Array<Record<string, unknown>> = [];
let feedType = 'all_events';
const eqCalls: Array<[string, unknown]> = [];

function builder(table: string) {
  const node: Record<string, unknown> = {};
  for (const m of ['select', 'eq', 'neq', 'gte', 'lte', 'order', 'update', 'in', 'limit']) node[m] = m === 'eq' ? (c: string, v: unknown) => { if (table === 'golf_events') eqCalls.push([c, v]); return node; } : () => node;
  node.range = async (from: number, to: number) => (table === 'golf_events' ? { data: EVENTS.slice(from, to + 1), error: null } : { data: [], error: null });
  node.single = async () =>
    table === 'golf_calendar_feeds'
      ? { data: { id: 'feed-1', feed_token: 'x', feed_type: feedType, team_id: 'team-1', user_id: 'user-1', name: 'Team', is_active: true, last_synced_at: null }, error: null }
      : { data: null, error: null };
  node.maybeSingle = async () => (table === 'golf_team_settings' ? { data: { timezone: 'America/New_York' }, error: null } : { data: null, error: null });
  node.then = (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) => Promise.resolve({ data: null, error: null }).then(resolve, reject);
  return node;
}
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ from: (t: string) => builder(t), rpc: async () => ({ data: true, error: null }) }) }));

import { GET } from '@/app/api/calendar/feeds/[token]/route';

let counter = 0;
async function feedText(): Promise<string> {
  const token = `audit-fixes-feed-token-${String(++counter).padStart(16, '0')}`;
  const res = await GET(new Request(`http://x/api/calendar/feeds/${token}`) as never, { params: Promise.resolve({ token }) });
  return res.text();
}
const vevent = (ics: string, id: string): string => ics.split('BEGIN:VEVENT').find((b) => b.includes(`UID:${id}@helm-golf`)) ?? '';


beforeEach(() => {
  EVENTS.length = 0;
  eqCalls.length = 0;
  feedType = 'all_events';
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(NOW));
});
afterEach(() => {
  vi.useRealTimers();
});

describe('iCal feed (calendar audit F7, F17, F18)', () => {
  it('F7: an all-day event stored as the team\u2019s local day edges (Oct 2 to 11:59 PM Oct 3, New York) runs Oct 2-3, not Oct 2-4', async () => {
    EVENTS.push(row('edge', { all_day: true, start_time: '2026-10-02T04:00:00Z', end_time: '2026-10-04T03:59:00Z' }));
    const v = vevent(await feedText(), 'edge');
    expect(v).toContain('DTSTART;VALUE=DATE:20261002');
    // Exclusive: the first day not in the event.
    expect(v).toContain('DTEND;VALUE=DATE:20261004');
  });

  it('F7: a local-edge end on the next local midnight is exclusive too', async () => {
    EVENTS.push(row('edge0', { all_day: true, start_time: '2026-10-02T04:00:00Z', end_time: '2026-10-04T04:00:00Z' }));
    const v = vevent(await feedText(), 'edge0');
    expect(v).toContain('DTSTART;VALUE=DATE:20261002');
    expect(v).toContain('DTEND;VALUE=DATE:20261004');
  });

  it('F7: the app\u2019s own UTC-midnight all-day rows still end the day after their last day', async () => {
    EVENTS.push(row('utc', { all_day: true, start_time: '2026-10-02T00:00:00Z', end_time: '2026-10-03T00:00:00Z' }));
    const v = vevent(await feedText(), 'utc');
    expect(v).toContain('DTSTART;VALUE=DATE:20261002');
    expect(v).toContain('DTEND;VALUE=DATE:20261004');
  });

  it('F17: scheduled and completed events are CONFIRMED; cancelled stays CANCELLED', async () => {
    EVENTS.push(row('s', { status: 'scheduled' }), row('c', { status: 'completed' }), row('x', { status: 'cancelled' }));
    const ics = await feedText();
    expect(vevent(ics, 's')).toContain('STATUS:CONFIRMED');
    expect(vevent(ics, 'c')).toContain('STATUS:CONFIRMED');
    expect(vevent(ics, 'x')).toContain('STATUS:CANCELLED');
  });

  it('F18: the qualifying feed filters on the real event type, qualifier', async () => {
    feedType = 'qualifying';
    await feedText();
    expect(eqCalls).toContainEqual(['event_type', 'qualifier']);
    expect(eqCalls).not.toContainEqual(['event_type', 'qualifying']);
  });
});
