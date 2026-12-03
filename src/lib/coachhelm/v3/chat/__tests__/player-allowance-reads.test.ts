import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
  read: { data: null as unknown, error: null as unknown },
  upsert: vi.fn(async () => ({ error: null })),
  // `update(...)...select()` resolves to the rows the compare-and-swap matched.
  update: vi.fn((_values: unknown) => undefined as unknown),
  insert: vi.fn(async (_values: unknown) => ({ error: null as unknown })),
  adminThrows: false,
}));

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => {
    if (db.adminThrows) throw new Error('no service key');
    const chain: Record<string, unknown> = {
      select: () => chain,
      eq: () => chain,
      maybeSingle: async () => db.read,
      upsert: db.upsert,
      update: (values: unknown) => {
        db.update(values);
        return { eq: () => ({ eq: () => ({ eq: () => ({ select: async () => ({ data: [{ cost_micros: 1 }], error: null }) }) }) }) };
      },
      insert: db.insert,
    };
    return { from: () => chain };
  },
}));

import { readBucket, recordPlayerSpend } from '../player-allowance';

/** W-ASK-25, S-ASK.player.out: the player's meter is a word and only a word; a missing table is off, and a failed read never resets the week. */

const ZONE = 'America/New_York';

beforeEach(() => {
  db.read = { data: null, error: null };
  db.adminThrows = false;
  db.upsert.mockClear();
  db.update.mockClear();
  db.insert.mockClear();
});

describe('readBucket', () => {
  it('returns the word alone, with no amount a player could read', async () => {
    db.read = { data: { cost_micros: 4_500_000, cap_micros: 5_000_000 }, error: null };
    await expect(readBucket('p1', ZONE)).resolves.toBe('low');
  });

  it('a row cap wins over the default', async () => {
    db.read = { data: { cost_micros: 1_000_000, cap_micros: 1_000_000 }, error: null };
    await expect(readBucket('p1', ZONE)).resolves.toBe('out');
  });

  it('no row this week is plenty', async () => {
    await expect(readBucket('p1', ZONE)).resolves.toBe('plenty');
  });

  it('a missing table or no service key is null, so player Ask stays off', async () => {
    db.read = { data: null, error: { code: '42P01' } };
    await expect(readBucket('p1', ZONE)).resolves.toBeNull();
    db.adminThrows = true;
    await expect(readBucket('p1', ZONE)).resolves.toBeNull();
  });
});

describe('recordPlayerSpend', () => {
  it('adds to this week, in micros, by compare-and-swap', async () => {
    db.read = { data: { cost_micros: 1_000_000 }, error: null };
    await recordPlayerSpend({ playerId: 'p1', teamId: 't1', zone: ZONE, usd: 0.25 });
    expect(db.update).toHaveBeenCalledWith(expect.objectContaining({ cost_micros: 1_250_000 }));
    expect(db.upsert).not.toHaveBeenCalled();
  });

  it('a failed read writes nothing: a blind write would start the week over', async () => {
    db.read = { data: null, error: { message: 'down' } };
    await recordPlayerSpend({ playerId: 'p1', teamId: 't1', zone: ZONE, usd: 0.25 });
    expect(db.update).not.toHaveBeenCalled();
    expect(db.insert).not.toHaveBeenCalled();
  });
});
