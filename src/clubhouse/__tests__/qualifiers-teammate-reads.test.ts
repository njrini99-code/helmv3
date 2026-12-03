import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * Qualifiers board, owner decision Q6 (held 20261202140000): a player reads teammates' rounds through
 * golf_qualifier_board_rounds (score and place only), falling back to golf_rounds only while the function is not
 * applied; a coach keeps reading golf_rounds.
 */

const logServer = vi.hoisted(() => vi.fn());
vi.mock('../lib/track-server', () => ({ chLogServer: logServer }));
const tables = vi.hoisted(() => ({ current: {} as import('./supabase-fake').ChFakeTables }));
vi.mock('@/lib/supabase/server', async () => (await import('./supabase-fake')).fakeServer(tables));

import { loadQualifierDetail, loadQualifierList } from '../data/qualifiers';

const Q = 'a0000000-0000-4000-8000-0000000000q1';
const qualifier = {
  id: Q,
  team_id: 't1',
  name: 'Fall qualifier',
  description: null,
  status: 'active',
  start_date: '2026-10-01',
  end_date: null,
  entry_deadline: null,
  course_name: 'Hope Valley CC',
  rules: null,
  num_rounds: 2,
  selection_slots_total: 5,
  selection_slots_coach_pick: 1,
  selection_state: 'scoring',
  is_test: false,
};
const players = [
  { id: 'p1', first_name: 'Eli', last_name: 'Brandt', graduation_year: 2027 },
  { id: 'p2', first_name: 'Max', last_name: 'Mate', graduation_year: 2027 },
];
const entries = players.map((player) => ({ qualifier_id: Q, player_id: player.id, player }));
const boardRound = (id: string, player: string, total: number) => ({
  id,
  qualifier_id: Q,
  player_id: player,
  qualifier_round_number: 1,
  total_score: total,
  score_to_par: total - 72,
  round_date: '2026-10-02',
  course_name: 'Hope Valley CC',
  holes_played: 18,
  status: 'completed',
  created_at: '2026-10-02T18:00:00Z',
});

function setup(opts: { fn: 'answers' | 'missing' | 'fails' }) {
  const fn = vi.fn(() =>
    opts.fn === 'fails' ? { error: { code: '42501', message: 'denied' } } : { data: [boardRound('r1', 'p1', 72), boardRound('r2', 'p2', 75)] },
  );
  const table = vi.fn(() => ({ data: [boardRound('r1', 'p1', 72), boardRound('r2', 'p2', 75)] }));
  tables.current = {
    golf_qualifiers: (filters) => ({ data: filters.some(([k]) => k === 'order') ? [qualifier] : qualifier }),
    golf_qualifier_entries: { data: entries },
    golf_rounds: table,
    golf_qualifier_round_courses: { data: [] },
    golf_qualifier_selections: { data: [] },
    golf_holes: { data: [] },
    'rpc:get_qualifier_selection_reasons': { data: [] },
    'rpc:golf_player_profiles': { data: players },
    ...(opts.fn === 'missing' ? {} : { 'rpc:golf_qualifier_board_rounds': fn }),
  };
  return { fn, table };
}

afterEach(() => {
  tables.current = {};
  logServer.mockClear();
});

describe('Qualifier board rounds (Q6)', () => {
  it('a player reads the board through the function, with the qualifier ids, and never the golf_rounds table', async () => {
    const { fn, table } = setup({ fn: 'answers' });
    const detail = await loadQualifierDetail({ role: 'player', teamId: 't1', playerId: 'p1', qualifierId: Q });
    expect(detail?.roundsError).toBe(false);
    expect(detail?.board).not.toBeNull();
    expect(fn).toHaveBeenCalledWith([['args', [{ p_qualifier_ids: [Q] }]]]);
    expect(table).not.toHaveBeenCalled();
  });

  it('the player list reads the same way', async () => {
    const { fn, table } = setup({ fn: 'answers' });
    await loadQualifierList({ role: 'player', teamId: 't1', playerId: 'p1' });
    expect(fn).toHaveBeenCalled();
    expect(table).not.toHaveBeenCalled();
  });

  it('a coach reads golf_rounds as before and never calls the function', async () => {
    const { fn, table } = setup({ fn: 'answers' });
    const detail = await loadQualifierDetail({ role: 'coach', teamId: 't1', playerId: null, qualifierId: Q });
    expect(detail?.roundsError).toBe(false);
    expect(table).toHaveBeenCalled();
    expect(fn).not.toHaveBeenCalled();
  });

  it('before the migration (no such function) a player falls back to the table and the board is the same', async () => {
    const viaFn = setup({ fn: 'answers' });
    const withFn = await loadQualifierDetail({ role: 'player', teamId: 't1', playerId: 'p1', qualifierId: Q });
    expect(viaFn.table).not.toHaveBeenCalled();
    const viaTable = setup({ fn: 'missing' });
    const withTable = await loadQualifierDetail({ role: 'player', teamId: 't1', playerId: 'p1', qualifierId: Q });
    expect(viaTable.table).toHaveBeenCalled();
    expect(withTable?.board).toEqual(withFn?.board);
  });

  it('any other function error is a failed rounds read: flagged, no board, logged, and no fallback', async () => {
    const { table } = setup({ fn: 'fails' });
    const detail = await loadQualifierDetail({ role: 'player', teamId: 't1', playerId: 'p1', qualifierId: Q });
    expect(detail?.roundsError).toBe(true);
    expect(detail?.board).toBeNull();
    expect(table).not.toHaveBeenCalled();
    expect(logServer).toHaveBeenCalledWith('qualifiers', 'rounds', expect.objectContaining({ code: '42501' }), 'qualifiers');
  });
});
