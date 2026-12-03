import type { ChFakeAnswer } from '../../__tests__/supabase-fake';

/**
 * A `golf_shots` answer for the table fake (supabase-fake.ts), for a loader that also asks which rounds were shot-tracked
 * (`loadMeasuredRounds`, stats-common.ts). That read is the one that selects `distance_to_hole_after`: it gets one usable shot on
 * each of the 18 holes for each round in `measured`, so those rounds clear the hole-coverage floor (S3: 14 of 18) and read as
 * shot-tracked, and any other round with strokes gained reads as estimated from the scorecard. The read's own round ids and page are
 * honoured (18 rows a round would otherwise page forever in a fake that ignores `range`). Every other read of the table (the putt
 * bands, the longest putt) gets `other`, as before.
 */
export function shotsAnswer(measured: readonly string[], other: ChFakeAnswer = { data: [] }) {
  return (filters: Array<[string, unknown[]]>): ChFakeAnswer => {
    if (!filters.some(([op, args]) => op === 'select' && String(args[0]).includes('distance_to_hole_after'))) return other;
    const asked = filters.find(([op, args]) => op === 'in' && args[0] === 'round_id')?.[1][1] as readonly string[] | undefined;
    const range = filters.find(([op]) => op === 'range')?.[1] as [number, number] | undefined;
    const rows = measured
      .filter((id) => !asked || asked.includes(id))
      .flatMap((id) => Array.from({ length: 18 }, (_, i) => ({ round_id: id, hole_number: i + 1, distance_to_hole_after: 100, putt_made: null, result: null })));
    return { data: range ? rows.slice(range[0], range[1] + 1) : rows };
  };
}
