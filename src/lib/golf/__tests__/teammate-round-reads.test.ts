import { describe, expect, it, vi } from 'vitest';
import { BOARD_ROUND_COLUMNS, isMissingFunction, readQualifierBoardRounds, readTeammateRoundTotals, TEAMMATE_READ_MAX_IDS } from '../teammate-round-reads';

type Reply = { data: unknown; error: unknown };
const MISSING = { code: 'PGRST202', message: 'Could not find the function' };
const UNDEFINED_FN = { code: '42883', message: 'function does not exist' };

/**
 * A client whose rpc and table reads answer from the handlers, by page. The rpc and the table query both end in
 * `.order(...).range(from, to)`, as the paged reads issue them; every call is recorded.
 */
function client(opts: { rpc?: (from: number, to: number) => Reply; table?: (from: number, to: number) => Reply }) {
  const calls: Array<{ kind: 'rpc' | 'table'; name: string; args?: unknown; select?: string; filters: Array<[string, string, unknown]>; range?: [number, number] }> = [];
  const ranged = (call: (typeof calls)[number], answer: (from: number, to: number) => Reply) => ({
    order: (column: string, o: { ascending: boolean }) => {
      call.filters.push(['order', column, o.ascending]);
      return {
        range: async (from: number, to: number) => {
          call.range = [from, to];
          return answer(from, to);
        },
      };
    },
  });
  const rpc = vi.fn((name: string, args: unknown) => {
    const call = { kind: 'rpc' as const, name, args, filters: [] as Array<[string, string, unknown]> };
    calls.push(call);
    return ranged(call, opts.rpc ?? (() => ({ data: [], error: null })));
  });
  const from = vi.fn((name: string) => {
    const call = { kind: 'table' as const, name, filters: [] as Array<[string, string, unknown]>, select: '' };
    calls.push(call);
    const q = {
      select: (s: string) => ((call.select = s), q),
      in: (c: string, v: unknown) => (call.filters.push(['in', c, v]), q),
      eq: (c: string, v: unknown) => (call.filters.push(['eq', c, v]), q),
      ...ranged(call, opts.table ?? (() => ({ data: [], error: null }))),
    };
    return q;
  });
  return { supabase: { rpc, from } as never, rpc, from, calls };
}

const boardRow = (id: string, player = 'p1') => ({
  id,
  qualifier_id: 'q1',
  player_id: player,
  qualifier_round_number: 1,
  total_score: 72,
  score_to_par: 0,
  round_date: '2026-12-01',
  course_name: 'Finley',
  holes_played: 18,
  status: 'completed',
  created_at: '2026-12-01T18:00:00Z',
});

describe('isMissingFunction', () => {
  it('is true only for PostgREST\'s and Postgres\'s "no such function"', () => {
    expect(isMissingFunction(MISSING)).toBe(true);
    expect(isMissingFunction(UNDEFINED_FN)).toBe(true);
    expect(isMissingFunction({ code: '42501', message: 'denied' })).toBe(false);
    expect(isMissingFunction({ code: 'PGRST205', message: 'no table' })).toBe(false);
    expect(isMissingFunction(null)).toBe(false);
  });
});

describe('readQualifierBoardRounds', () => {
  it('makes no request for an empty list', async () => {
    const c = client({});
    expect(await readQualifierBoardRounds(c.supabase, [])).toEqual({ data: [], error: null });
    expect(c.rpc).not.toHaveBeenCalled();
    expect(c.from).not.toHaveBeenCalled();
  });

  it('reads through the board function, ordered by id, and never touches the table', async () => {
    const c = client({ rpc: () => ({ data: [boardRow('r1'), boardRow('r2', 'p2')], error: null }) });
    const res = await readQualifierBoardRounds(c.supabase, ['q1']);
    expect(res).toEqual({ data: [boardRow('r1'), boardRow('r2', 'p2')], error: null });
    expect(c.rpc).toHaveBeenCalledWith('golf_qualifier_board_rounds', { p_qualifier_ids: ['q1'] });
    expect(c.calls[0]!.filters).toEqual([['order', 'id', true]]);
    expect(c.from).not.toHaveBeenCalled();
  });

  it('pages past the 1,000-row cap', async () => {
    const page = (from: number, n: number) => Array.from({ length: n }, (_, i) => boardRow(`r${from + i}`));
    const c = client({ rpc: (from) => ({ data: from === 0 ? page(0, 1000) : page(1000, 3), error: null }) });
    const res = await readQualifierBoardRounds(c.supabase, ['q1']);
    expect(res.data).toHaveLength(1003);
    expect(c.rpc).toHaveBeenCalledTimes(2);
  });

  it.each([MISSING, UNDEFINED_FN])('falls back to the table while the function is not applied (%o)', async (missing) => {
    const c = client({ rpc: () => ({ data: null, error: missing }), table: () => ({ data: [boardRow('r1')], error: null }) });
    const res = await readQualifierBoardRounds(c.supabase, ['q1']);
    expect(res).toEqual({ data: [boardRow('r1')], error: null });
    const table = c.calls.find((x) => x.kind === 'table')!;
    expect(table.name).toBe('golf_rounds');
    expect(table.select).toBe(BOARD_ROUND_COLUMNS);
    expect(table.filters).toEqual([
      ['in', 'qualifier_id', ['q1']],
      ['eq', 'status', 'completed'],
      ['eq', 'is_test', false],
      ['order', 'id', true],
    ]);
  });

  it('returns any other function error as an error, not an empty board, and does not fall back', async () => {
    const denied = { code: '42501', message: 'denied' };
    const c = client({ rpc: () => ({ data: null, error: denied }) });
    expect(await readQualifierBoardRounds(c.supabase, ['q1'])).toEqual({ data: null, error: denied });
    expect(c.from).not.toHaveBeenCalled();
  });

  it('returns a failed fallback read as an error', async () => {
    const boom = { message: 'rounds' };
    const c = client({ rpc: () => ({ data: null, error: MISSING }), table: () => ({ data: null, error: boom }) });
    expect(await readQualifierBoardRounds(c.supabase, ['q1'])).toEqual({ data: null, error: boom });
  });

  it('refuses more ids than the function takes, without a request', async () => {
    const c = client({});
    const ids = Array.from({ length: TEAMMATE_READ_MAX_IDS + 1 }, (_, i) => `q${i}`);
    const res = await readQualifierBoardRounds(c.supabase, ids);
    expect(res.data).toBeNull();
    expect(res.error).not.toBeNull();
    expect(c.rpc).not.toHaveBeenCalled();
  });

  it('asks only for the board\'s columns: no notes, recap, strokes gained or holes', () => {
    const cols = BOARD_ROUND_COLUMNS.split(',').map((s) => s.trim());
    expect(cols).toEqual(['id', 'qualifier_id', 'player_id', 'qualifier_round_number', 'total_score', 'score_to_par', 'round_date', 'course_name', 'holes_played', 'status', 'created_at']);
  });
});

describe('readTeammateRoundTotals', () => {
  const total = (id: string) => ({ id, player_id: 'p2', status: 'completed', total_score: 74 });

  it('makes no request for an empty list', async () => {
    const c = client({});
    expect(await readTeammateRoundTotals(c.supabase, [])).toEqual({ data: [], error: null });
    expect(c.rpc).not.toHaveBeenCalled();
  });

  it('reads through the totals function', async () => {
    const c = client({ rpc: () => ({ data: [total('r1')], error: null }) });
    expect(await readTeammateRoundTotals(c.supabase, ['r1'])).toEqual({ data: [total('r1')], error: null });
    expect(c.rpc).toHaveBeenCalledWith('golf_teammate_round_totals', { p_round_ids: ['r1'] });
    expect(c.from).not.toHaveBeenCalled();
  });

  it('falls back to the four columns of the table while the function is not applied', async () => {
    const c = client({ rpc: () => ({ data: null, error: MISSING }), table: () => ({ data: [total('r1')], error: null }) });
    expect(await readTeammateRoundTotals(c.supabase, ['r1'])).toEqual({ data: [total('r1')], error: null });
    const table = c.calls.find((x) => x.kind === 'table')!;
    expect(table.select).toBe('id, player_id, status, total_score');
    expect(table.filters).toEqual([
      ['in', 'id', ['r1']],
      ['order', 'id', true],
    ]);
  });

  it('returns any other error as an error', async () => {
    const boom = { code: 'XX000', message: 'boom' };
    const c = client({ rpc: () => ({ data: null, error: boom }) });
    expect(await readTeammateRoundTotals(c.supabase, ['r1'])).toEqual({ data: null, error: boom });
  });
});
