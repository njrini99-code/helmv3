import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('../../lib/track-server', () => ({ chLogServer: vi.fn() }));
const answers = vi.hoisted(() => ({ cache: { data: [], error: null } as { data: unknown; error: unknown }, holes: { data: [], error: null } as { data: unknown; error: unknown }, verdicts: { data: [], error: null } as { data: unknown; error: unknown } }));
vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(async () => ({
    from(table: string) {
      const chain: Record<string, unknown> = {};
      for (const m of ['select', 'eq', 'order', 'limit', 'in']) chain[m] = () => chain;
      const res = () => (table === 'golf_round_stats_cache' ? answers.cache : table === 'golf_holes' ? answers.holes : { data: [], error: null });
      chain.then = (ok: (r: unknown) => unknown) => Promise.resolve(res()).then(ok);
      return chain;
    },
  })),
}));
vi.mock('../coachhelm-dive-shape', () => ({ exampleRoundIds: () => ['r1'] }));
vi.mock('../season', () => ({ seasonStartDate: () => '2026-08-01' }));

import { loadReadExtras } from '../coachhelm-read-extras';
import { readFocusVerdicts } from '../coachhelm-engine';

/** S8 (audit sweep 2026-12-02): a read that failed is said to have failed, never drawn as "none". */
describe('loadReadExtras', () => {
  const raw = { id: 'i1', evidence: {} } as never;

  it('names the reads beside the rounds that did not load, and carries nothing for them', async () => {
    answers.cache = { data: null, error: { message: 'down' } };
    answers.holes = { data: null, error: { message: 'down' } };
    const out = await loadReadExtras({ playerId: 'p1', raw });
    expect(out?.failed).toEqual(['cache', 'holes']);
    expect(out?.cache).toEqual([]);
    expect(out?.holes).toEqual([]);
  });

  it('carries no failed field when every read loaded', async () => {
    answers.cache = { data: [], error: null };
    answers.holes = { data: [], error: null };
    expect((await loadReadExtras({ playerId: 'p1', raw }))?.failed).toBeUndefined();
  });
});

describe('readFocusVerdicts', () => {
  const client = (error: unknown) =>
    ({
      from: () => {
        const chain: Record<string, unknown> = {};
        for (const m of ['select', 'in']) chain[m] = () => chain;
        chain.order = async () => ({ data: null, error });
        return chain;
      },
    }) as never;

  it('calls onFail for a failed read, and not for the held columns being absent or for the flag being off', async () => {
    const failed = vi.fn();
    await readFocusVerdicts(client({ code: 'XX000', message: 'down' }), ['i1'], true, failed);
    expect(failed).toHaveBeenCalledTimes(1);
    const quiet = vi.fn();
    await readFocusVerdicts(client({ code: '42703', message: 'column does not exist' }), ['i1'], true, quiet);
    await readFocusVerdicts(client({ code: 'XX000', message: 'down' }), ['i1'], false, quiet);
    expect(quiet).not.toHaveBeenCalled();
  });
});
