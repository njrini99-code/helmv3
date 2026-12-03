/**
 * Q11 after the migration review (2026-12-02): `on_team` from golf_qualifier_entrant_names means an ACTIVE member.
 * An inactive or pending member is still on the team, so they stay in the field; only a removed member, or one with
 * no membership row, has left.
 */
import { describe, expect, it } from 'vitest';
import { applyScoreCorrections, entryOutOf, latestCorrections, readEntrantNames, readScoreCorrections, stillMember } from '../qualifier-adjustments';

describe('stillMember', () => {
  it('an active member is on the team', () => {
    expect(stillMember({ on_team: true, member_status: 'active' })).toBe(true);
  });
  it('an inactive or pending member is still on the team (not "Left team")', () => {
    expect(stillMember({ on_team: false, member_status: 'inactive' })).toBe(true);
    expect(stillMember({ on_team: false, member_status: 'pending' })).toBe(true);
  });
  it('a removed member, or one with no membership left, has left', () => {
    expect(stillMember({ on_team: false, member_status: 'removed' })).toBe(false);
    expect(stillMember({ on_team: false, member_status: null })).toBe(false);
    expect(stillMember({ on_team: false })).toBe(false);
  });
});

describe('entryOutOf', () => {
  it('reads WD and DQ from the entry status alone: no reason row is needed', () => {
    expect(entryOutOf('withdrawn')).toBe('withdrawn');
    expect(entryOutOf('disqualified')).toBe('disqualified');
    expect(entryOutOf('entered')).toBeNull();
    expect(entryOutOf(null)).toBeNull();
  });
});

describe('reading corrections and entrant names for many qualifiers', () => {
  const ids = Array.from({ length: 120 }, (_, i) => `q${i}`);
  const fake = (answer: (fn: string, slice: string[]) => { data?: unknown; error?: { code: string; message: string } }) => {
    const calls: Array<{ fn: string; slice: string[] }> = [];
    const sb = {
      rpc: async (fn: string, args: { p_qualifier_ids: string[] }) => {
        calls.push({ fn, slice: args.p_qualifier_ids });
        return { data: null, error: null, ...answer(fn, args.p_qualifier_ids) };
      },
    };
    return { sb: sb as never, calls };
  };

  it('asks for 50 qualifiers at a time, so none past the 50th is dropped, and joins the rows', async () => {
    const { sb, calls } = fake((_, slice) => ({ data: slice.map((q) => ({ qualifier_id: q, player_id: `p-${q}`, round_number: 1, total_score: 70, score_to_par: -2, corrected_at: 't' })) }));
    const res = await readScoreCorrections(sb, ids);
    expect(calls.map((c) => c.slice.length)).toEqual([50, 50, 20]);
    expect(calls.every((c) => c.fn === 'golf_qualifier_corrected_scores')).toBe(true);
    expect(res.rows.map((r) => r.qualifier_id)).toEqual(ids);
    expect(res).toMatchObject({ missing: false, error: null });
  });

  it('does the same for entrant names, and asks once for a duplicated id', async () => {
    const { sb, calls } = fake((_, slice) => ({ data: slice.map((q) => ({ qualifier_id: q, player_id: 'p', first_name: null, last_name: null, on_team: true })) }));
    const res = await readEntrantNames(sb, [...ids, ...ids]);
    expect(calls.map((c) => c.slice.length)).toEqual([50, 50, 20]);
    expect(res.rows).toHaveLength(120);
  });

  it('one slice that fails answers for the whole read: no rows, the error', async () => {
    const { sb } = fake((_, slice) => (slice[0] === 'q50' ? { error: { code: '42501', message: 'nope' } } : { data: [{ qualifier_id: slice[0], player_id: 'p', round_number: 1, total_score: 70, score_to_par: -2, corrected_at: 't' }] }));
    const res = await readScoreCorrections(sb, ids);
    expect(res.rows).toEqual([]);
    expect(res.error).toMatchObject({ code: '42501' });
  });

  it('a missing store (migration not applied) is reported as missing, not as an error', async () => {
    const { sb } = fake(() => ({ error: { code: 'PGRST202', message: 'no function' } }));
    expect(await readEntrantNames(sb, ids)).toEqual({ rows: [], missing: true, error: null });
  });

  it('no ids is no call', async () => {
    const { sb, calls } = fake(() => ({ data: [] }));
    expect(await readScoreCorrections(sb, [])).toEqual({ rows: [], missing: false, error: null });
    expect(calls).toEqual([]);
  });
});

describe('corrections of many qualifiers read together (the list read)', () => {
  // One player played round 1 in two qualifiers; the coach corrected it in B only.
  const rows = [
    { qualifier_id: 'A', player_id: 'p', qualifier_round_number: 1, total_score: 72, score_to_par: 0 },
    { qualifier_id: 'B', player_id: 'p', qualifier_round_number: 1, total_score: 80, score_to_par: 8 },
  ];
  const fix = (qualifier_id: string, total_score: number, corrected_at: string) => ({
    qualifier_id,
    player_id: 'p',
    round_number: 1,
    total_score,
    score_to_par: total_score - 72,
    corrected_at,
  });
  const make = (c: { qualifier_id: string; player_id: string; round_number: number; total_score: number; score_to_par: number }) => ({
    qualifier_id: c.qualifier_id,
    player_id: c.player_id,
    qualifier_round_number: c.round_number,
    total_score: c.total_score,
    score_to_par: c.score_to_par,
  });

  it('a correction in qualifier B corrects B’s round only, never the same player and round in A', () => {
    const out = applyScoreCorrections(rows, [fix('B', 76, '2026-12-01T10:00:00Z')], make);
    expect(out).toHaveLength(2);
    expect(out.find((r) => r.qualifier_id === 'A')).toEqual(rows[0]);
    expect(out.find((r) => r.qualifier_id === 'B')).toMatchObject({ total_score: 76, score_to_par: 4, corrected_from: 80 });
  });

  it('corrections of the same player and round in two qualifiers each keep their own latest', () => {
    const fixes = [fix('A', 71, '2026-12-01T12:00:00Z'), fix('B', 76, '2026-12-01T10:00:00Z')];
    expect(latestCorrections(fixes).size).toBe(2);
    const out = applyScoreCorrections(rows, fixes, make);
    expect(out.map((r) => [r.qualifier_id, r.total_score])).toEqual([
      ['A', 71],
      ['B', 76],
    ]);
  });

  it('a correction for a qualifier whose slot has no round enters one in that qualifier', () => {
    const out = applyScoreCorrections([rows[0]!], [fix('B', 76, '2026-12-01T10:00:00Z')], make);
    expect(out).toEqual([rows[0], { ...make(fix('B', 76, 'x')), corrected_from: null }]);
  });
});
