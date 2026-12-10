/**
 * `generateAlerts` personalizes its decline and pressure-gap thresholds on
 * every run: it asks the coach's BehaviorLearner for each one (bounded to
 * +/-25% inside `getPersonalizedThreshold`), and no flag decides that.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const { isFlagEnabled, getPersonalizedThresholdMock } = vi.hoisted(() => ({
  isFlagEnabled: vi.fn(),
  getPersonalizedThresholdMock: vi.fn(),
}));
vi.mock('@/lib/flags/is-enabled', () => ({ isFlagEnabled }));

const { getLearnedPreferencesMock, buildGlobalPatternLibraryMock } = vi.hoisted(() => ({
  getLearnedPreferencesMock: vi.fn(),
  buildGlobalPatternLibraryMock: vi.fn(),
}));
vi.mock('./learning', () => ({
  BehaviorLearner: vi.fn().mockImplementation(function BehaviorLearner() {
    return {
      getLearnedPreferences: getLearnedPreferencesMock,
      getPersonalizedThreshold: getPersonalizedThresholdMock,
    };
  }),
  CrossLearner: vi.fn().mockImplementation(function CrossLearner() {
    return { buildGlobalPatternLibrary: buildGlobalPatternLibraryMock };
  }),
}));

vi.mock('@/lib/server-error-logger', () => ({
  logServerError: vi.fn(),
  logServerEvent: vi.fn().mockResolvedValue(undefined),
}));

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function makeAdminClient(): any {
  const philosophyBuilder = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
  };
  const teamMembersBuilder = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    then: (resolve: (v: unknown) => void) => Promise.resolve(resolve({ data: [], error: null })),
  };
  return {
    from: vi.fn((table: string) => {
      if (table === 'golf_coach_philosophy') return philosophyBuilder;
      if (table === 'golf_team_members') return teamMembersBuilder;
      throw new Error(`Unexpected table: ${table}`);
    }),
  };
}

vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: vi.fn(() => makeAdminClient()) }));

import { coachHelmIntelligence } from './orchestrator';

describe('generateAlerts personalizes its thresholds', () => {
  beforeEach(() => {
    isFlagEnabled.mockReset();
    isFlagEnabled.mockReturnValue(false);
    getPersonalizedThresholdMock.mockReset().mockImplementation(async (_metric: string, defaultThreshold: number) => defaultThreshold);
    getLearnedPreferencesMock.mockReset().mockResolvedValue({
      alertFrequency: 'normal',
      preferredContentTypes: [],
      dismissRate: 0,
    });
    buildGlobalPatternLibraryMock.mockReset().mockResolvedValue([]);
  });

  it('asks the learner for both thresholds from the defaults, with no flag read', async () => {
    await coachHelmIntelligence.generateAlerts('coach-1', 'team-1');

    expect(getPersonalizedThresholdMock).toHaveBeenCalledWith('scoring_decline', expect.any(Number));
    expect(getPersonalizedThresholdMock).toHaveBeenCalledWith('pressure_gap', expect.any(Number));
    expect(isFlagEnabled).not.toHaveBeenCalledWith('coachhelm_v2_alert_personalization');
  });
});
