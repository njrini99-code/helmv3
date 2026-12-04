import { describe, expect, it } from 'vitest';
import { noCardNote } from '../latest-round-model';

/**
 * HOME-11 (owner pick B, 3 Dec 2026): a round with some holes scored hole by hole keeps its card hidden (the card needs all
 * 18) but its line is true: how many holes were recorded, which are missing, and where to see them.
 */
describe('a round with some holes recorded (HOME-11)', () => {
  it('says how many, names up to four missing holes, and points at the recap when there is one', () => {
    expect(noCardNote({ holesRecorded: 16, holesMissing: [17, 18] }, 'Open recap')).toBe('16 of 18 holes recorded; holes 17 and 18 are missing. Open recap to see them.');
    expect(noCardNote({ holesRecorded: 17, holesMissing: [9] }, 'Open recap')).toBe('17 of 18 holes recorded; hole 9 is missing. Open recap to see them.');
    expect(noCardNote({ holesRecorded: 15, holesMissing: [3, 9, 17] })).toBe('15 of 18 holes recorded; holes 3, 9 and 17 are missing.');
  });

  it('with many missing, the count alone; with none recorded, the posted-as-a-total line as before', () => {
    expect(noCardNote({ holesRecorded: 9, holesMissing: [10, 11, 12, 13, 14, 15, 16, 17, 18] }, 'Open the round recap')).toBe('9 of 18 holes recorded. Open the round recap to see them.');
    expect(noCardNote({}, 'Open recap')).toBe('Posted as a total. Hole-by-hole scores weren’t recorded for this round.');
  });
});
