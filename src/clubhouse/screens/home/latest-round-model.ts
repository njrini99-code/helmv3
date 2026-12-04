import type { ChLatestRound } from '../../data/home';

/**
 * The latest round's pager and its no-card line, shared by the player's phone card (PlayerHomePhone), the coach's
 * (CoachLatest), the desk (LatestRound) and the round sheet (HomePhone). Pure, so it is tested without a render.
 */

/** The page on show: the one chosen, kept in range when a re-read brings fewer rounds (0 with none). */
export const pageIndex = (i: number, count: number): number => Math.min(Math.max(0, i), Math.max(0, count - 1));

/** One step from the page on show, wrapping at either end. */
export const pageStep = (at: number, d: 1 | -1, count: number): number => (count > 0 ? (pageIndex(at, count) + d + count) % count : 0);

/**
 * What a round without its card says (CH-2303): posted as a total, or, when only some holes were scored hole by hole,
 * how many were (the card needs all 18, so it is not drawn).
 */
export function noCardNote(r: Pick<ChLatestRound, 'holesRecorded'>): string {
  const n = r.holesRecorded;
  return n ? `Posted as a total. Hole-by-hole scores were recorded for ${n} of 18 holes.` : 'Posted as a total. Hole-by-hole scores weren’t recorded for this round.';
}
