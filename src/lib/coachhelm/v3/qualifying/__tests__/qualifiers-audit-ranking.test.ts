/**
 * Qualifiers audit 2026-12-02: the ranking rules the board and the selection workspace share (ranking.ts).
 * Q3 (like with like during play), Q4 (best N owes N), Q16 (rounds with no stored number fill free slots only).
 */
import { describe, expect, it } from 'vitest';
import { comparePace, rankStandings, roundsOwed, slottedRounds, standingsFinal, type StandingKey } from '../ranking';
import { applyScoreCorrections, entryOutOf, latestCorrections } from '@/lib/golf/qualifier-adjustments';

const k = (name: string, toPar: number, total: number, played: number): StandingKey => ({ name, toPar, total, played });

describe('Q3: short cards rank below full ones only once the standings are final', () => {
  const field = [k('Full', 4, 148, 2), k('Short', -2, 70, 1), k('Fuller', 6, 150, 2)];
  it('during play the order is by pace: the short card at −2 a round leads', () => {
    expect(rankStandings(field, (x) => x, 'coach', false).map((p) => p.item.name)).toEqual(['Short', 'Full', 'Fuller']);
  });
  it('once final, the short card goes below every full card', () => {
    expect(rankStandings(field, (x) => x, 'coach', true).map((p) => p.item.name)).toEqual(['Full', 'Fuller', 'Short']);
  });
  it('final means the qualifier completed or selection closed/selected', () => {
    expect(standingsFinal('in_progress', 'scoring')).toBe(false);
    expect(standingsFinal('in_progress', 'open')).toBe(false);
    expect(standingsFinal('completed', 'scoring')).toBe(true);
    expect(standingsFinal('in_progress', 'closed')).toBe(true);
    expect(standingsFinal('in_progress', 'selected')).toBe(true);
  });
  it('pace compares without rounding: +3 over two rounds is behind +1 over one, and level paces tie', () => {
    expect(comparePace(k('a', 3, 146, 2), k('b', 1, 73, 1))).toBeGreaterThan(0); // 1.5 a round vs 1 a round
    const level = rankStandings([k('a', 2, 144, 2), k('b', 1, 72, 1)], (x) => x, 'coach', false);
    expect(level.map((p) => [p.position, p.tied])).toEqual([
      [1, true],
      [1, true],
    ]);
  });
  it('with every card the same length, pace and final agree', () => {
    const same = [k('a', 3, 147, 2), k('b', -1, 143, 2), k('c', 3, 146, 2)];
    const names = (final: boolean) => rankStandings(same, (x) => x, 'coach', final).map((p) => p.item.name);
    expect(names(false)).toEqual(names(true));
  });
});

describe('Q16: a round with no stored number fills a free slot, never more than the qualifier has', () => {
  const r = (number: number | null, total = 72) => ({ number, total, toPar: total - 72 });
  it('numbered rounds keep their slot; a second in one slot does not count', () => {
    expect(slottedRounds([r(1), r(1, 80), r(2)], 3)).toEqual([
      { index: 0, slot: 1 },
      { index: 2, slot: 2 },
    ]);
  });
  it('unnumbered rounds fill the lowest free slots and stop at the number of rounds', () => {
    expect(slottedRounds([r(null), r(null), r(null), r(2)], 2)).toEqual([
      { index: 3, slot: 2 },
      { index: 0, slot: 1 },
    ]);
  });
  it('a round without strokes or to par never counts', () => {
    expect(slottedRounds([{ number: 1, total: null, toPar: null }, { number: 2, total: 72, toPar: null }], 2)).toEqual([]);
  });
});

describe('Q4: rounds owed respect best N, and nobody out of the field owes a round', () => {
  it('owes every round without best N', () => expect(roundsOwed(1, 3, null)).toBe(2));
  it('owes only N with best N', () => {
    expect(roundsOwed(2, 3, 2)).toBe(0);
    expect(roundsOwed(1, 3, 2)).toBe(1);
  });
  it('out of the field owes none', () => expect(roundsOwed(0, 3, null, true)).toBe(0));
});

describe('Q1: a coach’s correction overlays the round on the qualifier only', () => {
  const rows = [
    { qualifier_id: 'q', player_id: 'p', qualifier_round_number: 1, total_score: 80, score_to_par: 8 },
    { qualifier_id: 'q', player_id: 'p', qualifier_round_number: 2, total_score: 75, score_to_par: 3 },
  ];
  const fix = (round_number: number, total_score: number, corrected_at: string) => ({
    qualifier_id: 'q',
    player_id: 'p',
    round_number,
    total_score,
    score_to_par: total_score - 72,
    corrected_at,
  });
  it('the newest correction for a slot wins, and keeps what the card had', () => {
    const out = applyScoreCorrections(rows, [fix(1, 78, '2026-12-01T10:00:00Z'), fix(1, 77, '2026-12-01T11:00:00Z')], () => {
      throw new Error('no entered round expected');
    });
    expect(out[0]).toMatchObject({ total_score: 77, score_to_par: 5, corrected_from: 80 });
    expect(out[1]).toEqual(rows[1]);
    expect(rows[0]!.total_score).toBe(80);
  });
  it('a correction for an empty slot enters a round', () => {
    const out = applyScoreCorrections(rows, [fix(3, 74, '2026-12-01T10:00:00Z')], (c) => ({
      qualifier_id: c.qualifier_id,
      player_id: c.player_id,
      qualifier_round_number: c.round_number,
      total_score: c.total_score,
      score_to_par: c.score_to_par,
    }));
    expect(out).toHaveLength(3);
    expect(out[2]).toMatchObject({ qualifier_round_number: 3, total_score: 74, corrected_from: null });
  });
  it('latestCorrections keys by qualifier, player and round', () => {
    expect([...latestCorrections([fix(1, 70, 'a'), fix(2, 71, 'a')]).keys()]).toEqual(['q:p:1', 'q:p:2']);
  });
  it('only withdrawn and disqualified entries are out of the field', () => {
    expect(['entered', 'completed', null, 'withdrawn', 'disqualified'].map(entryOutOf)).toEqual([null, null, null, 'withdrawn', 'disqualified']);
  });
});
