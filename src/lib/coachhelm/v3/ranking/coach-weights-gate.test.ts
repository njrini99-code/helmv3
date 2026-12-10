/**
 * `loadCoachWeightsForPlayer` (./score.ts): the outcome-weight read. A
 * calibrated weight (sample_n >= MIN_CALIBRATED_SAMPLES) for the player's
 * primary coach multiplies into `scoreInsight`'s rank score; a player with no
 * active team has no coach and ranks neutral, with no weight read.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

// No flag decides the outcome weights (coachhelm_corrections_v1 stays off here, so the outcome path runs alone; see
// __tests__/coach-weights-corrections.test.ts for the corrections path).
const { isFlagEnabled } = vi.hoisted(() => ({ isFlagEnabled: vi.fn(() => false) }));
vi.mock('@/lib/flags/is-enabled', () => ({ isFlagEnabled }));
// The corrections W (Slice 6a) is its own read with its own tests
// (__tests__/coach-weights-corrections.test.ts): here it finds no corrections,
// so only the outcome-weight gate is exercised.
vi.mock('@/lib/coachhelm/v3/corrections/load-weights', () => ({
  loadCorrectionWeightsForPlayer: vi.fn(async () => ({})),
  loadCorrectionWeightsForPlayers: vi.fn(async () => new Map()),
}));

import { loadCoachWeightsForPlayer, scoreInsight, type RankableInsight } from './score';

const PLAYER_ID = 'player-1';
const TEAM_ID = 'team-1';
const COACH_ID = 'coach-1';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function makeSupabase(fromSpy: ReturnType<typeof vi.fn>): any {
  return { from: fromSpy };
}

/** Deliberately omits `metric`/`sample_n` so coachabilityBoost/sampleDamping
 * stay neutral (1.0) — isolates the coach_weight factor under test. */
function makeInsight(overrides: Partial<RankableInsight> = {}): RankableInsight {
  return {
    insight_type: 'putting_lag_distance',
    strokes_impact: 1.2,
    confidence: 0.8,
    priority: 'medium',
    ...overrides,
  };
}

describe('loadCoachWeightsForPlayer: the outcome weights', () => {
  let fromSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    isFlagEnabled.mockReset().mockReturnValue(false);
    fromSpy = vi.fn();
  });

  it('a player with no active team: {} (neutral rank) and the weights table is never read', async () => {
    fromSpy.mockImplementation((table: string) => {
      if (table === 'golf_team_members') {
        return { select: () => ({ eq: () => ({ eq: () => ({ limit: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) }) }) };
      }
      throw new Error(`unexpected table in test: ${table}`);
    });
    const weights = await loadCoachWeightsForPlayer(makeSupabase(fromSpy), PLAYER_ID);
    expect(weights).toEqual({});
    expect(fromSpy.mock.calls.map((c) => c[0])).toEqual(['golf_team_members']);
    const insight = makeInsight();
    expect(scoreInsight(insight, weights)).toBe(scoreInsight(insight, {}));
  });

  it('resolves the coach and applies a calibrated weight (a live-production-shaped 1.6 @ sample_n 36)', async () => {
    // Corrections find nothing here (mocked above), so the outcome-weight path is exercised alone
    // (see __tests__/coach-weights-corrections.test.ts for the corrections path).
    fromSpy.mockImplementation((table: string) => {
      if (table === 'golf_team_members') {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                limit: () => ({
                  maybeSingle: async () => ({ data: { team_id: TEAM_ID }, error: null }),
                }),
              }),
            }),
          }),
        };
      }
      if (table === 'golf_team_coach_staff') {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                limit: () => ({
                  maybeSingle: async () => ({ data: { coach_id: COACH_ID }, error: null }),
                }),
              }),
            }),
          }),
        };
      }
      if (table === 'golf_coachhelm_coach_weights') {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                gte: async () => ({
                  data: [{ insight_type: 'putting_lag_distance', weight: 1.6, sample_n: 36 }],
                  error: null,
                }),
              }),
            }),
          }),
        };
      }
      throw new Error(`unexpected table in test: ${table}`);
    });

    const weights = await loadCoachWeightsForPlayer(makeSupabase(fromSpy), PLAYER_ID);
    expect(weights).toEqual({ putting_lag_distance: 1.6 });

    const insight = makeInsight();
    expect(scoreInsight(insight, weights)).toBeCloseTo(scoreInsight(insight, {}) * 1.6, 10);
  });
});
