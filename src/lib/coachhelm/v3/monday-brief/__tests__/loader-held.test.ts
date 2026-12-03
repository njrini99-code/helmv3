import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Show later (audit sweep 2026-12-02): the read page says "Held back for now", so the Monday brief must not bring a held read back, and
 * must bring it back once two rounds are posted. A missing corrections table (migration held) is no holds; any other failure fails closed.
 */

vi.mock('server-only', () => ({}));
vi.mock('@/lib/server-error-logger', () => ({ logServerEvent: vi.fn(async () => undefined) }));
vi.mock('@/lib/coachhelm/v3/insight-visibility', () => ({ applyInsightVisibility: (q: unknown) => q }));
vi.mock('@/lib/coachhelm/v3/analyst/reads/visibility', () => ({ withoutReadsHidden: (rows: unknown[]) => rows }));
vi.mock('@/lib/coachhelm/v3/team-pattern/flag', () => ({ teamPatternEnabled: () => false }));

import { loadBriefInputs } from '../loader';

type Res = { data: unknown; error: unknown };
const world = vi.hoisted(() => ({ tables: {} as Record<string, Res> }));

const client = {
  from(table: string) {
    const chain: Record<string, unknown> = {};
    for (const m of ['select', 'in', 'eq', 'or', 'not', 'order', 'range', 'is']) chain[m] = () => chain;
    chain.maybeSingle = async () => ({ data: null, error: null });
    chain.then = (ok: (r: Res) => unknown) => Promise.resolve(world.tables[table] ?? { data: [], error: null }).then(ok);
    return chain;
  },
};

const round = (id: string, date: string) => ({ id, player_id: 'p1', round_date: date, created_at: `${date}T20:00:00Z`, total_score: 80, front_nine: 40, back_nine: 40, holes_played: 18, total_putts: 30 });
const read = (id: string) => ({ id, player_id: 'p1', category: 'weakness', insight_type: 'putting', title: id, evidence: { ladder: 'likely' }, metadata: {}, created_at: '2026-10-01T00:00:00Z', signature: id, lifecycle_state: 'detected', priority: 1 });
const snooze = { id: 'c1', insight_id: 'r1', kind: 'snooze', checkpoint_round_id: 'b', created_at: '2026-10-10T12:00:00Z' };

beforeEach(() => {
  world.tables = {
    golf_team_members: { data: [{ player_id: 'p1' }], error: null },
    golf_players: { data: [{ id: 'p1', first_name: 'Eli', last_name: 'Stone' }], error: null },
    golf_coach_insights: { data: [read('r1'), read('r2')], error: null },
    golf_rounds: { data: [round('c', '2026-10-14'), round('b', '2026-10-09'), round('a', '2026-10-01')], error: null },
    golf_coachhelm_corrections: { data: [snooze], error: null },
  };
});

const ids = async () => (await loadBriefInputs(client as never, 'team-1', new Date('2026-10-19T12:00:00Z')))?.reads.map((r) => r.id);

describe('the Monday brief and Show later', () => {
  it('leaves a held read out while fewer than two rounds are posted since the answer', async () => {
    expect(await ids()).toEqual(['r2']);
  });

  it('brings it back once two rounds are posted since the answer', async () => {
    world.tables.golf_rounds = { data: [round('e', '2026-10-17'), round('d', '2026-10-15'), round('b', '2026-10-09'), round('a', '2026-10-01')], error: null };
    expect(await ids()).toEqual(['r1', 'r2']);
  });

  it('only the newest answer counts: a later Not this releases the hold', async () => {
    world.tables.golf_coachhelm_corrections = { data: [{ ...snooze, id: 'c2', kind: 'not_this', created_at: '2026-10-11T00:00:00Z' }, snooze], error: null };
    expect(await ids()).toEqual(['r1', 'r2']);
  });

  it('a corrections table that is not there yet means no holds', async () => {
    world.tables.golf_coachhelm_corrections = { data: null, error: { code: '42P01', message: 'no table' } };
    expect(await ids()).toEqual(['r1', 'r2']);
  });

  it('any other failure reading corrections fails closed', async () => {
    world.tables.golf_coachhelm_corrections = { data: null, error: { code: '57014', message: 'timeout' } };
    expect(await loadBriefInputs(client as never, 'team-1')).toBeNull();
  });
});
