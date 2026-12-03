import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/server-error-logger', () => ({
  logServerError: vi.fn().mockResolvedValue(undefined),
  logServerEvent: vi.fn().mockResolvedValue(undefined),
}));

import { logServerError, logServerEvent } from '@/lib/server-error-logger';
import { recordSpend, reserveBudget, settleSpend } from '../budget';

/**
 * Reserve-then-settle (audit 2026-12-02, finding 10): the check and the claim are one compare-and-swap on the day's row, so turns that start
 * together cannot all pass on the same remaining dollars. The fake below is a real, if tiny, table: every call yields to the event loop first,
 * so concurrent callers interleave exactly as concurrent requests do, and an UPDATE only matches if its `spent_usd` filter still holds.
 */
interface Row {
  coach_id: string;
  date: string;
  spent_usd: number;
  budget_usd: number;
  task_class_usage: Record<string, number>;
}

function fakeDb(opts: { settingsBudget?: number | null; seed?: Partial<Row> } = {}) {
  const today = new Date().toISOString().slice(0, 10);
  const rows: Row[] = opts.seed ? [{ coach_id: 'c1', date: today, spent_usd: 0, budget_usd: 3, task_class_usage: {}, ...opts.seed }] : [];
  const stats = { swapsLost: 0, writes: 0 };
  const tick = () => new Promise<void>((resolve) => setImmediate(resolve));

  const budgetTable = () => {
    const filters: Record<string, unknown> = {};
    let patch: Partial<Row> | null = null;
    const chain: Record<string, unknown> = {};
    const find = () => rows.find((r) => Object.entries(filters).every(([k, v]) => (r as unknown as Record<string, unknown>)[k] === v));
    Object.assign(chain, {
      select: () => chain,
      eq: (k: string, v: unknown) => {
        filters[k] = v;
        return chain;
      },
      update: (values: Partial<Row>) => {
        patch = values;
        return chain;
      },
      maybeSingle: async () => {
        await tick();
        const r = find();
        return { data: r ? { ...r, task_class_usage: { ...r.task_class_usage } } : null, error: null };
      },
      insert: async (values: Row) => {
        await tick();
        if (rows.some((r) => r.coach_id === values.coach_id && r.date === values.date)) return { error: { code: '23505', message: 'duplicate' } };
        rows.push({ ...values });
        stats.writes += 1;
        return { error: null };
      },
      then: (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) =>
        (async () => {
          await tick();
          const r = patch ? find() : undefined;
          if (!patch) return { data: [], error: null };
          if (!r) {
            stats.swapsLost += 1;
            return { data: [], error: null };
          }
          Object.assign(r, patch);
          stats.writes += 1;
          return { data: [{ spent_usd: r.spent_usd }], error: null };
        })().then(resolve, reject),
    });
    return chain;
  };

  const sb = {
    from: (table: string) => {
      if (table === 'golf_coachhelm_llm_budget') return budgetTable();
      const reply = table === 'golf_team_coach_staff' ? { team_id: 't1' } : table === 'golf_coachhelm_settings' ? (opts.settingsBudget === undefined ? null : { llm_budget_usd_per_day: opts.settingsBudget }) : null;
      const chain: Record<string, unknown> = { select: () => chain, eq: () => chain, limit: () => chain, maybeSingle: async () => ({ data: reply, error: null }) };
      return chain;
    },
  };
  return { sb: sb as never, rows, stats };
}

beforeEach(() => {
  vi.mocked(logServerError).mockClear();
  vi.mocked(logServerEvent).mockClear();
});

describe('reserveBudget', () => {
  it('claims the estimate before the model runs, and seeds the day with the claim', async () => {
    const { sb, rows } = fakeDb({ settingsBudget: 3 });
    const r = await reserveBudget(sb, 'c1', 0.05);
    expect(r).toMatchObject({ allowed: true, reserved_usd: 0.05, budget_usd: 3 });
    expect(rows[0]).toMatchObject({ spent_usd: 0.05, budget_usd: 3 });
  });

  it('lets exactly as many concurrent turns through as the budget has room for', async () => {
    // $0.25 left, $0.10 each: two fit, the other eight do not, however they interleave.
    const { sb, rows } = fakeDb({ seed: { spent_usd: 2.75, budget_usd: 3 } });
    const results = await Promise.all(Array.from({ length: 10 }, () => reserveBudget(sb, 'c1', 0.1)));
    expect(results.filter((r) => r.allowed)).toHaveLength(2);
    expect(results.filter((r) => !r.allowed).every((r) => r.fallback_reason === 'budget_exhausted' && r.reserved_usd === 0)).toBe(true);
    expect(rows[0]!.spent_usd).toBeCloseTo(2.95, 6);
  });

  it('seeds the day once when the first turns of the day arrive together', async () => {
    const { sb, rows } = fakeDb({ settingsBudget: 3 });
    const results = await Promise.all(Array.from({ length: 6 }, () => reserveBudget(sb, 'c1', 0.05)));
    expect(results.every((r) => r.allowed && r.reserved_usd === 0.05)).toBe(true);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.spent_usd).toBeCloseTo(0.3, 6);
  });

  it('refuses a switched-off budget and an exhausted one without writing anything', async () => {
    const off = fakeDb({ settingsBudget: 0 });
    expect(await reserveBudget(off.sb, 'c1', 0.05)).toMatchObject({ allowed: false, fallback_reason: 'budget_disabled', reserved_usd: 0 });
    expect(off.rows).toHaveLength(0);
    const spent = fakeDb({ seed: { spent_usd: 2.99, budget_usd: 3 } });
    expect(await reserveBudget(spent.sb, 'c1', 0.05)).toMatchObject({ allowed: false, fallback_reason: 'budget_exhausted' });
    expect(spent.rows[0]!.spent_usd).toBe(2.99);
  });

  it('is allowed unreserved, and says so, when the day’s row cannot be read', async () => {
    const sb = { from: () => ({ select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: { message: 'down' } }) }) }) }) }) } as never;
    const r = await reserveBudget(sb, 'c1', 0.05);
    expect(r).toMatchObject({ allowed: true, reserved_usd: 0 });
    expect(logServerError).toHaveBeenCalledWith(expect.stringContaining('could not be written'), expect.objectContaining({ action: 'v3.llm.reserve' }), 'warning');
  });
});

describe('settleSpend', () => {
  it('replaces the claim with what the turn cost: a short answer gives most of it back', async () => {
    const { sb, rows } = fakeDb({ settingsBudget: 3 });
    const claim = await reserveBudget(sb, 'c1', 0.05);
    await settleSpend(sb, { coach_id: 'c1', task: 'coach_chat', reserved_usd: claim.reserved_usd, cost_usd: 0.012, date: claim.date });
    expect(rows[0]!.spent_usd).toBeCloseTo(0.012, 6);
    expect(rows[0]!.task_class_usage.coach_chat).toBeCloseTo(0.012, 6);
  });

  it('gives the whole claim back for a turn that never reached the model', async () => {
    const { sb, rows } = fakeDb({ settingsBudget: 3 });
    const claim = await reserveBudget(sb, 'c1', 0.05);
    await settleSpend(sb, { coach_id: 'c1', task: 'coach_chat', reserved_usd: claim.reserved_usd, cost_usd: 0, date: claim.date });
    expect(rows[0]!.spent_usd).toBe(0);
  });

  it('never loses a concurrent settle or record: every dollar lands', async () => {
    const { sb, rows } = fakeDb({ seed: { spent_usd: 1, budget_usd: 3 } });
    await Promise.all([
      ...Array.from({ length: 5 }, () => settleSpend(sb, { coach_id: 'c1', task: 'coach_chat', reserved_usd: 0, cost_usd: 0.1 })),
      ...Array.from({ length: 5 }, () => recordSpend(sb, { coach_id: 'c1', task: 'chat_suggestions', cost_usd: 0.01 })),
    ]);
    expect(rows[0]!.spent_usd).toBeCloseTo(1.55, 6);
    expect(rows[0]!.task_class_usage.coach_chat).toBeCloseTo(0.5, 6);
    expect(rows[0]!.task_class_usage.chat_suggestions).toBeCloseTo(0.05, 6);
  });

  it('settles against the day the claim was made on, not the day it ended', async () => {
    const { sb, rows } = fakeDb({ seed: { date: '2026-11-09', spent_usd: 0.05, budget_usd: 3 } });
    await settleSpend(sb, { coach_id: 'c1', task: 'coach_chat', reserved_usd: 0.05, cost_usd: 0.02, date: '2026-11-09' });
    expect(rows[0]!.spent_usd).toBeCloseTo(0.02, 6);
    expect(rows).toHaveLength(1);
  });
});

describe('the platform-default line is said once per coach per day (audit finding 9)', () => {
  const said = (coach: string) => vi.mocked(logServerEvent).mock.calls.filter(([m]) => String(m).includes(coach));

  it('is not said again once the day has a row, however many turns follow', async () => {
    const { sb } = fakeDb({ settingsBudget: null });
    for (let i = 0; i < 4; i += 1) {
      const claim = await reserveBudget(sb, 'c1', 0.05);
      await settleSpend(sb, { coach_id: 'c1', task: 'coach_chat', reserved_usd: claim.reserved_usd, cost_usd: 0.02, date: claim.date });
    }
    expect(said('c1')).toHaveLength(1);
  });

  it('is not said at all by a spend on a day that already has a row', async () => {
    const { sb } = fakeDb({ settingsBudget: null, seed: { spent_usd: 0.1, budget_usd: 3 } });
    await recordSpend(sb, { coach_id: 'c1', task: 'coach_chat', cost_usd: 0.02 });
    await settleSpend(sb, { coach_id: 'c1', task: 'coach_chat', reserved_usd: 0, cost_usd: 0.02 });
    expect(said('c1')).toHaveLength(0);
  });
});
