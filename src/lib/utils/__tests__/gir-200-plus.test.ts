import { describe, expect, it } from 'vitest';
import { calculateStatsFromShots, type RawShot } from '../golf-stats-calculator-shots';
import { makeHoleInfo, makeRawShot, makeRoundInfo } from '@/test/fixtures/golf-shots';

/**
 * Stats tab scout (2026-12-03): the "200+" band read `girPct200_225 ?? girPct225Plus`, so whenever 200–225 had a shot every approach
 * from 225 and out was dropped. `girPct200Plus` and `approachProx200Plus` count both bands together.
 */

const round = makeRoundInfo({ id: 'round-1', holes_played: 18 });

/** A par 4: a drive, then an approach from `yards` that finds the green (`feet` left) or misses it, then putts out. */
function hole(n: number, yards: number, green: { feet: number } | 'miss'): RawShot[] {
  const hit = green !== 'miss';
  const shots: RawShot[] = [
    makeRawShot({ hole_number: n, shot_number: 1, shot_type: 'tee', club_type: 'driver', lie_before: 'tee', distance_to_hole_before: 450, distance_unit_before: 'yards', result: 'fairway', distance_to_hole_after: yards, distance_unit_after: 'yards', shot_distance: 450 - yards }),
    makeRawShot({ hole_number: n, shot_number: 2, shot_type: 'approach', club_type: 'non_driver', lie_before: 'fairway', distance_to_hole_before: yards, distance_unit_before: 'yards', result: hit ? 'green' : 'rough', distance_to_hole_after: hit ? green.feet : 15, distance_unit_after: hit ? 'feet' : 'yards', shot_distance: yards }),
  ];
  let k = 3;
  if (!hit) shots.push(makeRawShot({ hole_number: n, shot_number: k++, shot_type: 'chip', club_type: 'non_driver', lie_before: 'rough', distance_to_hole_before: 15, distance_unit_before: 'yards', result: 'green', distance_to_hole_after: 4, distance_unit_after: 'feet', shot_distance: 15 }));
  const from = hit ? green.feet : 4;
  shots.push(makeRawShot({ hole_number: n, shot_number: k, shot_type: 'putting', club_type: 'putter', lie_before: 'green', distance_to_hole_before: from, distance_unit_before: 'feet', result: 'hole', distance_to_hole_after: 0, distance_unit_after: 'feet', shot_distance: 0, putt_distance_feet: from, putt_made: true }));
  return shots;
}

describe('the 200+ band counts everything from 200 yards out', () => {
  it('sums greens hit across 200–225 and 225+, and averages both bands’ finishes', () => {
    // 210: hit (20 ft). 240: hit (40 ft). 250: missed.
    const shots = [...hole(1, 210, { feet: 20 }), ...hole(2, 240, { feet: 40 }), ...hole(3, 250, 'miss')];
    const holes = [1, 2, 3].map((n) => makeHoleInfo({ hole_number: n, par: 4, yardage: 450 }));
    const s = calculateStatsFromShots(shots, holes, [round]);

    expect(s.girPct200_225).toBe(100);
    expect(s.girPct225Plus).toBe(50);
    // Not 100 (the old `200_225 ?? 225Plus`), not 75 (an average of the two rates): 2 of 3.
    expect(s.girPct200Plus).toBeCloseTo(66.7, 0);
    expect(s.approachProx200_225).toBe(20);
    expect(s.approachProx225Plus).toBe(40);
    expect(s.approachProx200Plus).toBe(30);
  });

  it('reads only 225+ when nothing came from 200–225, and nothing when neither has a shot', () => {
    const s = calculateStatsFromShots(hole(1, 240, { feet: 30 }), [makeHoleInfo({ hole_number: 1, par: 4, yardage: 450 })], [round]);
    expect(s.girPct200_225).toBeNull();
    expect(s.girPct200Plus).toBe(100);
    expect(s.approachProx200Plus).toBe(30);

    const none = calculateStatsFromShots(hole(1, 150, { feet: 10 }), [makeHoleInfo({ hole_number: 1, par: 4, yardage: 450 })], [round]);
    expect(none.girPct200Plus).toBeNull();
    expect(none.approachProx200Plus).toBeNull();
  });
});
