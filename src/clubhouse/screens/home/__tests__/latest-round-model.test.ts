import { describe, expect, it } from 'vitest';
import { noCardNote, pageIndex, pageStep } from '../latest-round-model';

/**
 * Tab scout, Home (2026-12-03): the latest round's pager kept its page when a re-read brought fewer rounds ("3 of 2", or no
 * round drawn), and a round with some holes scored said its holes "weren't recorded".
 */
describe('the latest round’s pager stays in range', () => {
  it('pageIndex clamps the chosen page to the rounds there are', () => {
    expect(pageIndex(2, 3)).toBe(2);
    expect(pageIndex(2, 2)).toBe(1);
    expect(pageIndex(2, 1)).toBe(0);
    expect(pageIndex(2, 0)).toBe(0);
  });

  it('pageStep steps from the clamped page and wraps', () => {
    expect(pageStep(0, -1, 3)).toBe(2);
    expect(pageStep(2, 1, 3)).toBe(0);
    // Page 3 of a list that shrank to 2: shown as 2 of 2, so Previous goes to 1 of 2 and Next wraps to 1 of 2.
    expect(pageStep(2, -1, 2)).toBe(0);
    expect(pageStep(2, 1, 2)).toBe(0);
    expect(pageStep(0, 1, 0)).toBe(0);
  });
});

describe('the no-card line (CH-2303)', () => {
  it('says how many holes were recorded when some were, and "weren’t recorded" only when none were', () => {
    // HOME-11 (owner pick B) rewords #2759's line: "9 of 18 holes recorded." (home-11-partial-card.test.ts covers the rest).
    expect(noCardNote({ holesRecorded: 9 })).toBe('9 of 18 holes recorded.');
    expect(noCardNote({})).toBe('Posted as a total. Hole-by-hole scores weren’t recorded for this round.');
  });
});
