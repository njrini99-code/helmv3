import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The scheduled publish cron's tick (RULES F6): a due plan goes through the coach's own publish as `golf_practice_plan_publish_scheduled`;
 * one that can't go is cleared and its coach told once; a stale or already-taken plan waits; a failure with no reason is retried for
 * 30 minutes. Due-ness is the database's comparison of instants (`publish_at <= now`), so a zone or daylight saving can't move it:
 * the wall clock to instant step is tested in practice-schedule-time.test.ts.
 */
const publish = vi.fn();
vi.mock('@/lib/golf/practice-publish-core', () => ({ runPracticePublish: (...a: unknown[]) => publish(...a) }));
vi.mock('@/lib/server-error-logger', () => ({ logServerError: vi.fn(), logServerEvent: vi.fn() }));
vi.mock('@/lib/golf/practice-fanout', () => ({ fanOutPracticePlan: vi.fn() }));

import { runScheduledPublishes, scheduleFailedNotice } from '../practice-scheduled-publish';

type Row = { id: string; version: number; publish_at: string };
let due: { data: Row[] | null; error: { code?: string; message: string } | null };
const filters: Array<[string, ...unknown[]]> = [];
const rpc = vi.fn();
const fanOut = vi.fn();
const sb = {
  from: () => {
    const chain: Record<string, unknown> = {};
    for (const k of ['select', 'not', 'lte', 'order']) chain[k] = (...a: unknown[]) => (filters.push([k, ...a]), chain);
    chain.limit = () => Promise.resolve(due);
    return chain;
  },
  rpc: (...a: unknown[]) => rpc(...a),
} as never;

const NOW = new Date('2026-12-02T04:00:30Z');
const row = (id: string, publishAt = '2026-12-02T04:00:00+00:00', version = 3): Row => ({ id, version, publish_at: publishAt });
const ok = { success: true, version: 2, recipients: 9, documentId: null, firstPublish: true, day: 'Wednesday' };

beforeEach(() => {
  publish.mockReset();
  rpc.mockReset();
  fanOut.mockReset();
  filters.length = 0;
  due = { data: [], error: null };
});

describe('scheduled publish tick', () => {
  it('reads only plans whose time has come, by instant', async () => {
    await runScheduledPublishes(sb, NOW, { fanOut });
    expect(filters).toContainEqual(['lte', 'publish_at', NOW.toISOString()]);
    expect(filters).toContainEqual(['not', 'publish_at', 'is', null]);
  });

  it('a plan not yet due is not read, so nothing is published', async () => {
    const run = await runScheduledPublishes(sb, NOW, { fanOut });
    expect(run).toEqual({ due: 0, published: 0, failed: 0, waiting: 0 });
    expect(publish).not.toHaveBeenCalled();
  });

  it('publishes a due plan through the coach’s publish, as the scheduled write, telling players now', async () => {
    due = { data: [row('p1')], error: null };
    publish.mockImplementation(async (_sb: unknown, input: unknown, write: (a: unknown) => Promise<unknown>) => {
      rpc.mockResolvedValueOnce({ data: [{ published_version: 2 }], error: null });
      await write({ p_plan_id: 'p1', p_expected_version: 3, p_changes: [], p_notified: true });
      expect(input).toEqual({ planId: 'p1', expectedVersion: 3, notify: 'now' });
      return ok;
    });
    const run = await runScheduledPublishes(sb, NOW, { fanOut });
    expect(rpc).toHaveBeenCalledWith('golf_practice_plan_publish_scheduled', { p_plan_id: 'p1', p_expected_version: 3, p_changes: [], p_notified: true });
    expect(run).toMatchObject({ due: 1, published: 1, failed: 0 });
    expect(fanOut).not.toHaveBeenCalled();
  });

  it('a plan the coach already published by hand (or another run took) waits quietly: no clear, no notice', async () => {
    due = { data: [row('p1')], error: null };
    publish.mockResolvedValue({ success: false, error: 'x', code: 'CH-17020', token: 'practice_plan_not_due' });
    const run = await runScheduledPublishes(sb, NOW, { fanOut });
    expect(run).toMatchObject({ published: 0, failed: 0, waiting: 1 });
    expect(rpc).not.toHaveBeenCalled();
    expect(fanOut).not.toHaveBeenCalled();
  });

  it('a plan saved since the read waits for the next tick', async () => {
    due = { data: [row('p1')], error: null };
    publish.mockResolvedValue({ success: false, error: 'x', code: 'CH-17505', stale: true, token: 'practice_plan_stale' });
    expect(await runScheduledPublishes(sb, NOW, { fanOut })).toMatchObject({ waiting: 1, failed: 0 });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('a plan with problems is not published: its exact schedule is cleared and the coach who set it is told why', async () => {
    due = { data: [row('p1')], error: null };
    publish.mockResolvedValue({ success: false, error: 'Stations need groups.', code: 'CH-17115', invalid: true, day: 'Wednesday' });
    rpc.mockResolvedValue({ data: 'coach-user', error: null });
    const run = await runScheduledPublishes(sb, NOW, { fanOut });
    expect(rpc).toHaveBeenCalledWith('golf_practice_plan_clear_publish_at', { p_plan_id: 'p1', p_publish_at: '2026-12-02T04:00:00+00:00' });
    expect(run).toMatchObject({ failed: 1, published: 0 });
    expect(fanOut).toHaveBeenCalledWith('p1', 3, 'schedule_failed', [
      { userIds: ['coach-user'], title: 'Wednesday’s plan didn’t publish', body: 'Stations need groups. Nothing was sent. Open the plan to fix it and publish.' },
    ]);
  });

  it('two runs on the same failure tell the coach once: only the run that clears the schedule learns who to tell', async () => {
    due = { data: [row('p1')], error: null };
    publish.mockResolvedValue({ success: false, error: 'Stations need groups.', code: 'CH-17115', invalid: true, day: 'Wednesday' });
    rpc.mockResolvedValueOnce({ data: 'coach-user', error: null }).mockResolvedValueOnce({ data: null, error: null });
    await runScheduledPublishes(sb, NOW, { fanOut });
    const second = await runScheduledPublishes(sb, NOW, { fanOut });
    expect(fanOut).toHaveBeenCalledTimes(1);
    expect(second).toMatchObject({ failed: 0, waiting: 1 });
  });

  it('a refusal a retry won’t change (the setter left the team) is treated as a failure', async () => {
    due = { data: [row('p1')], error: null };
    publish.mockResolvedValue({ success: false, error: 'You can’t change this plan.', code: 'CH-17001', token: 'practice_plan_forbidden', day: 'Wednesday' });
    rpc.mockResolvedValue({ data: 'coach-user', error: null });
    expect(await runScheduledPublishes(sb, NOW, { fanOut })).toMatchObject({ failed: 1 });
  });

  it('a failure with no reason is retried, and after 30 minutes the coach is told', async () => {
    due = { data: [row('p1')], error: null };
    publish.mockResolvedValue({ success: false, error: 'Couldn’t publish the plan. Nothing was sent.', code: 'CH-17002', token: null, day: 'Wednesday' });
    expect(await runScheduledPublishes(sb, NOW, { fanOut })).toMatchObject({ waiting: 1, failed: 0 });
    expect(rpc).not.toHaveBeenCalled();
    rpc.mockResolvedValue({ data: 'coach-user', error: null });
    const late = await runScheduledPublishes(sb, new Date('2026-12-02T04:31:00Z'), { fanOut });
    expect(late).toMatchObject({ failed: 1 });
    expect(fanOut.mock.calls[0]![3][0].body).toBe('Something went wrong, so nothing was sent. Open the plan and publish it.');
  });

  it('does nothing while the migration isn’t applied', async () => {
    due = { data: null, error: { code: '42703', message: 'column publish_at does not exist' } };
    expect(await runScheduledPublishes(sb, NOW, { fanOut })).toMatchObject({ unavailable: true });
  });

  it('throws on any other read failure, so the job log shows it', async () => {
    due = { data: null, error: { code: '57014', message: 'timeout' } };
    await expect(runScheduledPublishes(sb, NOW, { fanOut })).rejects.toThrow('timeout');
  });
});

describe('the coach’s notice', () => {
  it('names the practice’s day', () => {
    expect(scheduleFailedNotice('Wednesday', 'Add a block to publish.').title).toBe('Wednesday’s plan didn’t publish');
    expect(scheduleFailedNotice(null, null).title).toBe('A practice plan didn’t publish');
  });
});
