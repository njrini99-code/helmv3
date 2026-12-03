import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Scheduled publish actions (RULES F6): signed in, the plan readable by this coach (plans are coach-only, so another team's plan is
 * no row), the day and time read in the team's zone, and the database function's refusals passed through in words.
 */
type Result = { data: unknown; error: { message: string; code?: string } | null };
const answers = new Map<string, Result[]>();
const next = (table: string): Result => answers.get(table)?.shift() ?? { data: null, error: null };
function from(table: string) {
  const chain: Record<string, unknown> = {
    select: () => chain,
    eq: () => chain,
    maybeSingle: () => Promise.resolve(next(table)),
  };
  return chain;
}
const rpc = vi.fn();
let user: { id: string } | null = { id: 'coach-user' };

vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ from, rpc: (...a: unknown[]) => rpc(...a), auth: { getUser: async () => ({ data: { user }, error: null }) } }) }));
vi.mock('@/lib/admin/observed-action', () => ({ withAdminObserved: (_n: string, _o: unknown, fn: unknown) => fn }));
vi.mock('@/lib/server-error-logger', () => ({ logServerError: vi.fn(), logServerEvent: vi.fn() }));
vi.mock('@/lib/golf/practice-fanout', () => ({ fanOutPracticePlan: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('next/server', () => ({ after: (fn: () => void) => fn() }));

import { cancelScheduledPublish, schedulePracticePublish } from '../practice-schedule';

const set = (table: string, ...r: Result[]) => answers.set(table, r);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-30T18:00:00Z'));
  answers.clear();
  rpc.mockReset().mockResolvedValue({ data: null, error: null });
  user = { id: 'coach-user' };
});
afterEach(() => vi.useRealTimers());

describe('schedulePracticePublish', () => {
  it('refuses a caller who isn’t signed in, before any write', async () => {
    user = null;
    const r = await schedulePracticePublish({ planId: 'p1', date: '2026-12-01', time: '20:00' });
    expect(r).toMatchObject({ success: false, code: 'CH-17020' });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('refuses a plan this coach can’t read (another team’s), before any write', async () => {
    set('golf_practice_plans', { data: null, error: null });
    const r = await schedulePracticePublish({ planId: 'p1', date: '2026-12-01', time: '20:00' });
    expect(r).toMatchObject({ success: false, error: 'That plan is gone.' });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('says so when the plan read fails, and writes nothing', async () => {
    set('golf_practice_plans', { data: null, error: { message: 'boom', code: '57014' } });
    const r = await schedulePracticePublish({ planId: 'p1', date: '2026-12-01', time: '20:00' });
    expect(r).toMatchObject({ success: false, error: 'Couldn’t schedule the publish. Nothing changed.' });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('reads the day and time in the team’s zone and sets that instant', async () => {
    set('golf_practice_plans', { data: { id: 'p1', team_id: 't1' }, error: null });
    set('golf_team_settings', { data: { timezone: 'America/Los_Angeles' }, error: null });
    const r = await schedulePracticePublish({ planId: 'p1', date: '2026-12-01', time: '20:00' });
    expect(r).toEqual({ success: true, publishAt: '2026-12-02T04:00:00.000Z' });
    expect(rpc).toHaveBeenCalledWith('golf_practice_plan_set_publish_at', { p_plan_id: 'p1', p_publish_at: '2026-12-02T04:00:00.000Z' });
  });

  it('refuses a time that has passed in the team’s zone without a write', async () => {
    set('golf_practice_plans', { data: { id: 'p1', team_id: 't1' }, error: null });
    set('golf_team_settings', { data: { timezone: 'America/Los_Angeles' }, error: null });
    const r = await schedulePracticePublish({ planId: 'p1', date: '2026-11-30', time: '09:00' });
    expect(r).toMatchObject({ success: false, error: 'Pick a time that hasn’t passed.' });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('passes the database’s refusal through in words: a player, or another team’s coach', async () => {
    set('golf_practice_plans', { data: { id: 'p1', team_id: 't1' }, error: null });
    rpc.mockResolvedValue({ data: null, error: { message: 'practice_plan_forbidden', code: '42501' } });
    const r = await schedulePracticePublish({ planId: 'p1', date: '2026-12-01', time: '20:00' });
    expect(r).toMatchObject({ success: false, error: 'You can’t change this plan.' });
  });

  it('a time at or after the practice’s start is refused in words', async () => {
    set('golf_practice_plans', { data: { id: 'p1', team_id: 't1' }, error: null });
    rpc.mockResolvedValue({ data: null, error: { message: 'practice_plan_schedule_late' } });
    expect(await schedulePracticePublish({ planId: 'p1', date: '2026-12-01', time: '20:00' })).toMatchObject({ success: false, error: 'Pick a time before practice starts.' });
  });
});

describe('cancelScheduledPublish', () => {
  it('cancels with a null time', async () => {
    set('golf_practice_plans', { data: { id: 'p1', team_id: 't1' }, error: null });
    expect(await cancelScheduledPublish({ planId: 'p1' })).toEqual({ success: true });
    expect(rpc).toHaveBeenCalledWith('golf_practice_plan_set_publish_at', { p_plan_id: 'p1', p_publish_at: null });
  });

  it('refuses a caller who isn’t signed in, and one who can’t read the plan', async () => {
    user = null;
    expect(await cancelScheduledPublish({ planId: 'p1' })).toMatchObject({ success: false });
    user = { id: 'coach-user' };
    set('golf_practice_plans', { data: null, error: null });
    expect(await cancelScheduledPublish({ planId: 'p1' })).toMatchObject({ success: false, error: 'That plan is gone.' });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('a refused cancel says the publish still goes', async () => {
    set('golf_practice_plans', { data: { id: 'p1', team_id: 't1' }, error: null });
    rpc.mockResolvedValue({ data: null, error: { message: 'network' } });
    expect(await cancelScheduledPublish({ planId: 'p1' })).toMatchObject({ success: false, error: 'Couldn’t cancel the scheduled publish. It still goes at its time.' });
  });
});
