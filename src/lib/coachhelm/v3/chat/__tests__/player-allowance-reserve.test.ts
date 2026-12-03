import { describe, expect, it, vi } from 'vitest';

interface Row {
  player_id: string;
  team_id: string;
  week_start: string;
  cost_micros: number;
  cap_micros: number | null;
}
const world = vi.hoisted(() => ({ rows: [] as Row[], failRead: false, loseSwaps: false }));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => {
    const tick = () => new Promise<void>((resolve) => setImmediate(resolve));
    return {
      from: () => {
        const f: Record<string, unknown> = {};
        let patch: Partial<Row> | null = null;
        const match = () => world.rows.find((r) => Object.entries(f).every(([k, v]) => (r as unknown as Record<string, unknown>)[k] === v));
        const chain: Record<string, unknown> = {};
        Object.assign(chain, {
          select: () => chain,
          eq: (k: string, v: unknown) => {
            f[k] = v;
            return chain;
          },
          update: (values: Partial<Row>) => {
            patch = values;
            return chain;
          },
          maybeSingle: async () => {
            await tick();
            if (world.failRead) return { data: null, error: { message: 'down' } };
            const r = match();
            return { data: r ? { ...r } : null, error: null };
          },
          insert: async (values: Row) => {
            await tick();
            if (world.rows.some((r) => r.player_id === values.player_id && r.week_start === values.week_start)) return { error: { code: '23505', message: 'duplicate' } };
            world.rows.push({ ...values, cap_micros: values.cap_micros ?? null });
            return { error: null };
          },
          then: (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) =>
            (async () => {
              await tick();
              const r = patch && !world.loseSwaps ? match() : undefined;
              if (!r) return { data: [], error: null };
              Object.assign(r, patch);
              return { data: [{ cost_micros: r.cost_micros }], error: null };
            })().then(resolve, reject),
        });
        return chain;
      },
    };
  },
}));

import { reservePlayerAllowance, settlePlayerSpend, weekStart } from '../player-allowance';

const ZONE = 'America/New_York';
const week = () => weekStart(new Date(), ZONE);
const row = (cost_micros: number, extra: Partial<Row> = {}): Row => ({ player_id: 'p1', team_id: 't1', week_start: week(), cost_micros, cap_micros: null, ...extra });
const reserve = (usd = 0.1) => reservePlayerAllowance({ playerId: 'p1', teamId: 't1', zone: ZONE, usd });

describe('reservePlayerAllowance and settlePlayerSpend (audit finding 10)', () => {
  it('claims the estimate before the turn and seeds the week', async () => {
    world.rows = [];
    world.failRead = false;
    const claim = await reserve(0.1);
    expect(claim).toMatchObject({ allowed: true, bucket: 'plenty', reserved_micros: 100_000, week: week() });
    expect(world.rows[0]!.cost_micros).toBe(100_000);
  });

  it('lets exactly as many concurrent turns through as the week has room for', async () => {
    // $0.25 left of the $5 week, $0.10 a turn: two fit.
    world.rows = [row(4_750_000)];
    const claims = await Promise.all(Array.from({ length: 8 }, () => reserve(0.1)));
    expect(claims.filter((c) => c?.bucket !== 'out')).toHaveLength(2);
    expect(world.rows[0]!.cost_micros).toBe(4_950_000);
  });

  it('is out when the week has less left than a turn, and claims nothing', async () => {
    world.rows = [row(4_950_000)];
    expect(await reserve(0.1)).toMatchObject({ allowed: false, bucket: 'out', reserved_micros: 0 });
    expect(world.rows[0]!.cost_micros).toBe(4_950_000);
  });

  it('allows a claim that takes exactly the week’s last dollars, though the meter after it reads out', async () => {
    // $0.10 left of the $5 week, $0.10 a turn: the claim fits to the cent, so the turn runs and is settled later.
    world.rows = [row(4_900_000)];
    expect(await reserve(0.1)).toMatchObject({ allowed: true, bucket: 'out', reserved_micros: 100_000 });
    expect(world.rows[0]!.cost_micros).toBe(5_000_000);
  });

  it('is refused as busy, not allowed through unreserved, when the swap keeps losing', async () => {
    world.rows = [row(1_000_000)];
    world.loseSwaps = true;
    const claim = await reserve(0.1);
    world.loseSwaps = false;
    expect(claim).toMatchObject({ allowed: false, bucket: 'out', reserved_micros: 0, busy: true });
    expect(world.rows[0]!.cost_micros).toBe(1_000_000);
  });

  it('honours a staff raise', async () => {
    world.rows = [row(4_950_000, { cap_micros: 10_000_000 })];
    expect(await reserve(0.1)).toMatchObject({ bucket: 'plenty', reserved_micros: 100_000 });
  });

  it('is null, so Ask stays off, where the allowance cannot be read', async () => {
    world.failRead = true;
    expect(await reserve()).toBeNull();
    world.failRead = false;
  });

  it('settles a claim for the real cost, gives all of it back for a turn that never ran, and never goes below zero', async () => {
    world.rows = [row(1_100_000)];
    await settlePlayerSpend({ playerId: 'p1', teamId: 't1', week: week(), reserved_micros: 100_000, usd: 0.03 });
    expect(world.rows[0]!.cost_micros).toBe(1_030_000);
    await settlePlayerSpend({ playerId: 'p1', teamId: 't1', week: week(), reserved_micros: 100_000, usd: 0 });
    expect(world.rows[0]!.cost_micros).toBe(930_000);
    world.rows = [row(50_000)];
    await settlePlayerSpend({ playerId: 'p1', teamId: 't1', week: week(), reserved_micros: 100_000, usd: 0 });
    expect(world.rows[0]!.cost_micros).toBe(0);
  });

  it('loses no concurrent settle', async () => {
    world.rows = [row(1_000_000)];
    await Promise.all(Array.from({ length: 6 }, () => settlePlayerSpend({ playerId: 'p1', teamId: 't1', week: week(), reserved_micros: 0, usd: 0.05 })));
    expect(world.rows[0]!.cost_micros).toBe(1_300_000);
  });

  it('a failed read writes nothing on settle', async () => {
    world.rows = [row(1_000_000)];
    world.failRead = true;
    await settlePlayerSpend({ playerId: 'p1', teamId: 't1', week: week(), reserved_micros: 0, usd: 0.5 });
    world.failRead = false;
    expect(world.rows[0]!.cost_micros).toBe(1_000_000);
  });
});
