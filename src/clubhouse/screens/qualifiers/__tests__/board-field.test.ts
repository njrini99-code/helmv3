/**
 * Qualifiers audit 2026-12-02 on the Clubhouse board: players out of the field (WD, DQ, left the team; Q10, Q11),
 * rounds owed with best N (Q4), and the CSV marking dropped rounds (P3 14).
 */
import { describe, expect, it } from 'vitest';
import { buildBoard, endedLive, missingRounds, type ChQEntrant, type ChQRound } from '../model';
import { standingsCsv } from '../export';

const e = (id: string, out?: ChQEntrant['out']): ChQEntrant => ({ playerId: id, name: id.toUpperCase(), classYear: null, ...(out ? { out } : {}) });
const rd = (playerId: string, number: number, total: number): ChQRound => ({
  id: `${playerId}${number}`,
  playerId,
  number,
  total,
  toPar: total - 72,
  date: '2026-11-0' + number,
  course: null,
  holesPlayed: 18,
});

describe('out of the field', () => {
  const board = buildBoard({
    entrants: [e('a'), e('b'), e('wd', 'withdrawn'), e('gone', 'left'), e('dq', 'disqualified')],
    rounds: [rd('a', 1, 74), rd('a', 2, 74), rd('b', 1, 76), rd('b', 2, 75), rd('wd', 1, 68), rd('gone', 1, 70), rd('gone', 2, 70)],
    squad: 1,
    picks: 0,
    status: 'completed',
    selectionState: 'closed',
    selections: null,
    numRounds: 2,
  });
  it('never take a place: the field ranks without them, however low they scored', () => {
    expect(board.rows.map((r) => r.playerId)).toEqual(['a', 'b']);
    expect(board.rows[0]!.state).toBe('qualified');
  });
  it('are drawn below the field with their rounds, scored first, and are never "missed"', () => {
    expect(board.out!.map((r) => [r.playerId, r.out, r.played, r.missed, r.position])).toEqual([
      ['gone', 'left', 2, false, null],
      ['wd', 'withdrawn', 1, false, null],
      ['dq', 'disqualified', 0, false, null],
    ]);
    expect(board.unscored).toEqual([]);
  });
  it('owe no rounds, and are not listed as missing one', () => {
    expect(board.owed).toBe(0);
    expect(missingRounds([...board.rows, ...board.out!], 2)).toEqual([]);
  });
  it('the CSV lists them after the field with why, and no place', () => {
    const csv = standingsCsv({ name: 'Q', board, numRounds: 2, day: '2026-12-02' });
    const last = csv.rows.slice(-3).map((r) => [r[0], r[1], r[r.length - 1]]);
    expect(last).toEqual([
      [null, 'GONE', 'Left team'],
      [null, 'WD', 'Withdrew'],
      [null, 'DQ', 'Disqualified'],
    ]);
  });
});

describe('best N: owed rounds and the CSV', () => {
  const board = buildBoard({
    entrants: [e('a'), e('b')],
    rounds: [rd('a', 1, 80), rd('a', 2, 72), rd('b', 1, 75)],
    squad: 1,
    picks: 0,
    status: 'in_progress',
    selectionState: 'scoring',
    selections: null,
    numRounds: 3,
    countBest: 2,
  });
  it('a player with N rounds in owes none; the board owes only what reaches N', () => {
    expect(board.owed).toBe(1);
    expect(endedLive({ status: 'in_progress', endDate: '2026-11-01', today: '2026-11-02', entrants: 2, numRounds: 3, submitted: 3, owed: board.owed } as never)).toEqual({
      outstanding: 1,
    });
    expect(missingRounds(board.rows, 3, 2)).toEqual(missingRounds(board.rows.filter((r) => r.playerId === 'b'), 3, 2));
  });
  it('the CSV names the dropped rounds when best N counts', () => {
    const three = buildBoard({
      entrants: [e('a')],
      rounds: [rd('a', 1, 80), rd('a', 2, 72), rd('a', 3, 73)],
      squad: 1,
      picks: 0,
      status: 'completed',
      selectionState: 'closed',
      selections: null,
      numRounds: 3,
      countBest: 2,
    });
    const csv = standingsCsv({ name: 'Q', board: three, numRounds: 3, day: '2026-12-02' });
    const col = csv.head.indexOf('Dropped');
    expect(col).toBeGreaterThan(0);
    expect(csv.rows[0]![col]).toBe('R1');
  });
});
