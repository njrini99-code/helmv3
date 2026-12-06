import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({}) }));
vi.mock('../../lib/track-server', () => ({ chLogServer: () => {} }));

import { latestWithHoles } from '../home';
import type { ChRound } from '../season';

/**
 * Tab scout, Home (2026-12-03): a round with 1 to 17 holes scored hole by hole said its holes "weren't recorded". The card
 * still needs all 18; the round now carries how many were recorded, for the line that says so.
 */
const round = (id: string): ChRound => ({
  id,
  player_id: 'p1',
  course_name: 'Pinehurst No. 2',
  tees_played: 'Blue',
  round_date: '2026-12-01',
  round_type: null,
  total_score: 74,
  score_to_par: 2,
  front_nine: null,
  back_nine: null,
  holes_played: 18,
  total_putts: null,
  total_gir: null,
  total_gir_possible: null,
  total_fairways_hit: null,
  total_fairways: null,
  strokes_gained_total: null,
  strokes_gained_tee: null,
  strokes_gained_approach: null,
  strokes_gained_around_green: null,
  strokes_gained_putting: null,
});
const holes = (roundId: string, n: number) => Array.from({ length: n }, (_, i) => ({ round_id: roundId, hole_number: i + 1, par: 4, score: 4 }));

function fakeSupabase(rows: Array<{ round_id: string; hole_number: number; par: number; score: number }>) {
  const query = { select: () => query, in: () => query, order: () => Promise.resolve({ data: rows, error: null }) };
  return { from: () => query } as unknown as Parameters<typeof latestWithHoles>[0];
}

describe('latestWithHoles: the card and the count of holes recorded', () => {
  it('a full card has its 18 holes and no count; none recorded has neither; some recorded has the count', async () => {
    const sb = fakeSupabase([...holes('full', 18), ...holes('part', 9)]);
    const { rounds } = await latestWithHoles(sb, [round('full'), round('part'), round('none')], () => 'Ana Ruiz');
    const [full, part, none] = rounds;
    expect(full?.holes).toHaveLength(18);
    expect(full?.holesRecorded).toBeUndefined();
    expect(part?.holes).toBeNull();
    expect(part?.holesRecorded).toBe(9);
    // HOME-11: and which holes have no score.
    expect(part?.holesMissing).toEqual([10, 11, 12, 13, 14, 15, 16, 17, 18]);
    expect(none?.holes).toBeNull();
    expect(none?.holesRecorded).toBeUndefined();
  });
});
