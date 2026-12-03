import { pluralWord } from '../lib/plural';
import type { ChRound } from './season';

/**
 * Measured or estimated: where a round's stored strokes gained came from.
 *
 * `recalculate_round_strokes_gained` (supabase/schemas/functions/public.sql) writes one of two things into the same columns. With
 * shots logged it sums each shot against the Tour's expected-strokes curve: measured. With holes scored and no usable shot it calls
 * `sg_estimate_from_holes`, which adds fixed credits for a fairway, a green, the putts, an up-and-down and a sand save: an estimate
 * that never reads the curve, so it is not on the Tour's scale. No column says which a round got.
 *
 * A usable shot is the function's own test, word for word: a shot row with a type, a lie and a distance before it, and an end (a
 * distance after, a made putt, or a holed result). The function measures a round from a single such shot, and its untracked holes add
 * nothing, which drags the round toward zero. So the app asks more (S3, stats audit 2026-12-02): a round counts as measured only when
 * at least 14 of its 18 holes (7 of 9 on a nine) have a usable shot (`SG_COVERAGE`, `coverageFloor`). A round below that keeps its score
 * and gives no strokes gained to any figure or to the three-round floor, as an estimated round does. `loadMeasuredRounds`
 * (stats-common.ts) asks the database; this file holds what the answer means, the one switch, and the words. It is pure and takes
 * `season.ts` as a type only, so a client screen may import it.
 */

/** S3: the share of a round's holes that must carry a usable shot before its strokes gained counts: 14 of 18, 7 of 9. */
export const SG_COVERAGE = 7 / 9;

/** How many holes of a round must carry a usable shot for it to count as measured: 14 on 18 holes, 7 on a nine. */
export function coverageFloor(holesPlayed: number | null | undefined): number {
  const holes = holesPlayed != null && holesPlayed > 0 ? holesPlayed : 18;
  return Math.ceil(holes * SG_COVERAGE - 1e-9);
}

/**
 * THE ONE FLAG. Whether a round whose strokes gained was estimated from the scorecard counts in a strokes gained average.
 *
 * `include`: every stored figure counts, as it always has; the screens say how many were estimated.
 * `exclude`: an estimated round keeps its score, putts and greens, and gives no strokes gained to any figure, floor or trend.
 *
 * `exclude` (stats and charts audit SC-07): `sg_estimate_from_holes` credits 1.75 minus the putts on a hole, a 31.5-putt baseline that is
 * not on the Tour scale, so an estimate mixed into an average moves it by numbers no shot earned.
 *
 * OPEN DECISION (stats audit 2026-12-02, S2): the owner has not approved this yet; `exclude` is the default until they do. It applies on
 * every screen that draws strokes gained or none: Stats, Coach Home and its four parts, Player Home, Roster, CoachHelm and Ask all load
 * their rounds through `sgPolicyAtSource` or `loadSgRounds` (stats-common.ts), so this line is the whole change.
 */
export const sgPolicy: { estimated: 'include' | 'exclude' } = { estimated: 'exclude' };

/** What the database said about a set of rounds. `error`: the read failed, so nothing is claimed either way. */
export interface ChSgSourceRead {
  /** The rounds whose strokes gained was measured from shots. */
  measured: ReadonlySet<string>;
  /** The rounds whose estimated strokes gained was taken out (only under `exclude`). */
  dropped: ReadonlySet<string>;
  error: boolean;
  /** Holes with a usable shot, per round that has any (S3). A dropped round with an entry was tracked on too few holes. */
  tracked?: ReadonlyMap<string, number>;
}

/** How a strokes gained figure's rounds split. Both zero when it rests on no round. */
export interface ChSgMix {
  /**
   * S10: the read that tells measured from estimated failed, so nobody knows what the figure rests on. The figure keeps the stored
   * values (never dropped on a guess) and says "SG basis unknown" instead of saying nothing.
   */
  unknown?: true;
  /** Rounds in the figure that were shot-tracked. */
  measured: number;
  /** Rounds estimated from the scorecard: in the figure when `estimatedCounted`, left out of it otherwise. */
  estimated: number;
  estimatedCounted: boolean;
}

const SG_KEYS = ['strokes_gained_total', 'strokes_gained_tee', 'strokes_gained_approach', 'strokes_gained_around_green', 'strokes_gained_putting'] as const;
const hasSg = (r: Pick<ChRound, 'strokes_gained_total'>) => r.strokes_gained_total != null;

/**
 * The rounds as the policy leaves them. Under `include`, or when the read failed, they are returned as they are. Under `exclude` an
 * estimated round is copied with its five strokes gained fields null, so every sum, floor and trend downstream skips it without knowing
 * why, and its score still counts. `dropped` names the rounds changed.
 */
export function sgCounted<T extends ChRound>(rounds: readonly T[], measured: { ids: ReadonlySet<string>; error: boolean } | null, policy: 'include' | 'exclude' = sgPolicy.estimated): { rounds: T[]; dropped: Set<string> } {
  const dropped = new Set<string>();
  if (policy === 'include' || !measured || measured.error) return { rounds: rounds as T[], dropped };
  const out = rounds.map((r) => {
    if (!hasSg(r) || measured.ids.has(r.id)) return r;
    dropped.add(r.id);
    const copy = { ...r };
    for (const k of SG_KEYS) (copy as ChRound)[k] = null;
    return copy;
  });
  return { rounds: out, dropped };
}

/** What a figure says when the measured read failed (S10): no split is claimed, and the basis is flagged as unknown. */
export const SG_BASIS_UNKNOWN: ChSgMix = { measured: 0, estimated: 0, estimatedCounted: false, unknown: true };

/**
 * The split for the rounds a figure reads (already the policy's, already the window's and the players' the figure counts). Null when
 * the read was not made. When it failed, `SG_BASIS_UNKNOWN`: the screen says the basis is unknown, never a guess and never silence.
 */
export function sgMixOf(rounds: readonly Pick<ChRound, 'id' | 'strokes_gained_total'>[], read: ChSgSourceRead | null | undefined): ChSgMix | null {
  if (!read) return null;
  if (read.error) return SG_BASIS_UNKNOWN;
  const withSg = rounds.filter(hasSg);
  const measured = withSg.filter((r) => read.measured.has(r.id)).length;
  const left = rounds.filter((r) => read.dropped.has(r.id)).length;
  return left > 0 || sgPolicy.estimated === 'exclude' ? { measured, estimated: left, estimatedCounted: false } : { measured, estimated: withSg.length - measured, estimatedCounted: true };
}

/** A figure that rests on estimated rounds alone: the figure itself is marked, not only the line under it. */
export function sgIsEstimate(mix: ChSgMix | null | undefined): boolean {
  return !!mix && mix.estimatedCounted && mix.estimated > 0 && mix.measured === 0;
}

const roundsWord = (n: number) => pluralWord(n, 'round');

/**
 * The line under a strokes gained figure. Nothing when every round was shot-tracked (the figure is what it says it is); "SG basis
 * unknown" when the read failed. "6 of 10 rounds shot-tracked; 4 estimated from the scorecard" when they are mixed; "Estimated from the scorecard: no
 * round shot-tracked" when none was; and, with estimated rounds left out, how many were.
 */
export function sgMixWords(mix: ChSgMix | null | undefined): string | null {
  if (mix?.unknown) return 'SG basis unknown';
  if (!mix || mix.estimated <= 0) return null;
  if (!mix.estimatedCounted) return `${mix.estimated} ${roundsWord(mix.estimated)} without full shot tracking left out`;
  if (mix.measured === 0) return 'Estimated from the scorecard: no round shot-tracked';
  return `${mix.measured} of ${mix.measured + mix.estimated} rounds shot-tracked; ${mix.estimated} estimated from the scorecard`;
}

/** The short form for a narrow cell or a row: "6 of 10 shot-tracked", "Estimated", "4 left out". */
export function sgMixShort(mix: ChSgMix | null | undefined): string | null {
  if (mix?.unknown) return 'SG basis unknown';
  if (!mix || mix.estimated <= 0) return null;
  if (!mix.estimatedCounted) return `${mix.estimated} left out`;
  if (mix.measured === 0) return 'Estimated';
  return `${mix.measured} of ${mix.measured + mix.estimated} shot-tracked`;
}
