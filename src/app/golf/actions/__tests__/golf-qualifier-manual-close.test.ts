/**
 * Qualifier status is coach-owned. A real submitted round may start a
 * qualifier, but neither the calendar date nor every entrant reaching the
 * configured round count may close it. Closing is an explicit coach action.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeSupabase, type FakeSupabase } from '@/test/fixtures/fake-supabase';

let fake: FakeSupabase;

/** coach_id_for_team as the database answers it: the coach id for a user who staffs the team, else null. */
const staffs = (byUser: Record<string, string>, team = 'team-1') => ({
  coach_id_for_team: async (args: unknown) => {
    const a = args as { p_team_id: string; p_user_id: string };
    return { data: a.p_team_id === team ? (byUser[a.p_user_id] ?? null) : null, error: null };
  },
});

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(async () => fake),
}));

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: vi.fn(() => fake),
}));

vi.mock('next/server', () => ({
  after: vi.fn(() => {}),
}));

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
  updateTag: vi.fn(),
}));

vi.mock('@/lib/server-error-logger', () => ({
  logServerError: vi.fn(async () => {}),
  logServerException: vi.fn(async () => {}),
  logServerEvent: vi.fn(async () => {}),
}));

vi.mock('@/lib/cache/golf-stats-calculator', () => ({
  invalidateOnRoundComplete: vi.fn(async () => ({ warnings: [] })),
}));

vi.mock('@/lib/coachhelm/core/post-round-trigger', () => ({
  postRoundTrigger: vi.fn(async () => ({ success: true })),
}));

vi.mock('@/lib/admin-logger', () => ({
  logRoundSubmitted: vi.fn(async () => {}),
}));

vi.mock('@/lib/notifications', () => ({
  notifyQualifierCreated: vi.fn(async () => {}),
}));

vi.mock('@/lib/notifications/email', () => ({
  sendEmailNotification: vi.fn(async () => ({ success: true })),
}));

vi.mock('@/lib/notifications/push', () => ({
  sendBulkPushNotification: vi.fn(async () => {}),
}));

import { submitGolfRoundComprehensive } from '../round-submit';
import { updateQualifierStatus } from '../qualifier-actions';

const COURSE_ID = '11111111-1111-4111-8111-111111111111';
const QUALIFIER_ID = '22222222-2222-4222-8222-222222222222';
const ROUND_ID = '33333333-3333-4333-8333-333333333333';

function input(): Parameters<typeof submitGolfRoundComprehensive>[0] {
  return {
    courseName: 'Qualifier Course',
    courseId: COURSE_ID,
    roundType: 'qualifier' as const,
    roundDate: '2026-08-25',
    qualifierId: QUALIFIER_ID,
    qualifierRoundNumber: 1,
    holes: Array.from({ length: 9 }, (_, index) => ({
      holeNumber: index + 1,
      par: 4,
      yardage: 400,
      score: 4,
      putts: 2,
      fairwayHit: true,
      greenInRegulation: true,
      drivingDistance: null,
      usedDriver: null,
      driveMissDirection: null,
      approachDistance: null,
      approachLie: null,
      approachProximity: null,
      approachMissDirection: null,
      scrambleAttempt: false,
      scrambleMade: false,
      sandSaveAttempt: false,
      sandSaveMade: false,
      penaltyStrokes: 0,
      firstPuttDistance: null,
      firstPuttLeave: null,
      firstPuttBreak: null,
      firstPuttSlope: null,
      firstPuttMissDirection: null,
      holedOutDistance: null,
      holedOutType: null,
      shots: [{
        shotNumber: 1,
        shotType: 'tee',
        clubType: 'driver',
        lieBefore: 'tee',
        distanceToHoleBefore: 400,
        distanceUnitBefore: 'yards',
        // Not 'hole': a one-shot holed chain contradicts score 4 / putts 2,
        // which the round-entry plausibility gate now refuses. This test is
        // about qualifier closure, so the shot is a partial (unholed) chain.
        result: 'fairway',
        distanceToHoleAfter: 150,
        distanceUnitAfter: 'yards',
        shotDistance: 400,
        isPenalty: false,
      }],
    })),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  fake = createFakeSupabase({
    user: { id: 'u-player' },
    tables: {
      golf_players: [{ id: 'player-1', user_id: 'u-player' }],
      golf_team_members: [],
      golf_rounds: [{
        id: ROUND_ID,
        player_id: 'player-1',
        status: 'in_progress',
        qualifier_id: QUALIFIER_ID,
        qualifier_round_number: 1,
      }],
      golf_qualifiers: [{ id: QUALIFIER_ID, status: 'upcoming', num_rounds: 1 }],
      golf_qualifier_entries: [{
        id: 'entry-1',
        qualifier_id: QUALIFIER_ID,
        player_id: 'player-1',
        rounds_completed: 1,
      }],
      golf_holes: [],
      golf_shots: [],
    },
    rpc: {
      submit_round_atomic: async () => ({ data: { success: true, warnings: [] }, error: null }),
    },
  });
});

describe('submitGolfRoundComprehensive — manual qualifier closure', () => {
  it('starts an upcoming qualifier but never auto-closes the final configured round', async () => {
    const result = await submitGolfRoundComprehensive(input(), ROUND_ID);

    expect(result).toMatchObject({ success: true });
    const qualifier = await fake
      .from('golf_qualifiers')
      .select('status')
      .eq('id', QUALIFIER_ID)
      .single();
    expect(qualifier.data?.status).toBe('in_progress');
  });

  it('does not claim a manual close succeeded when RLS matched no qualifier row', async () => {
    fake = createFakeSupabase({
      user: { id: 'u-coach' },
      tables: {
        golf_qualifiers: [{ id: QUALIFIER_ID, team_id: 'team-1', status: 'in_progress', selection_state: 'scoring' }],
        golf_coaches: [{ id: 'coach-1', user_id: 'u-coach', organization_id: 'org-1' }],
        golf_teams: [{ id: 'team-1', organization_id: 'org-1' }],
      },
      rpc: staffs({ 'u-coach': 'coach-1' }),
    });

    const originalFrom = fake.from.bind(fake);
    (fake as unknown as {
      from: (table: string) => ReturnType<FakeSupabase['from']>;
    }).from = (table) => {
      const builder = originalFrom(table);
      if (table !== 'golf_qualifiers') return builder;

      return {
        ...builder,
        update: () => ({
          eq: () => ({
            // The id, then the status compare-and-set.
            eq: () => ({
              // PostgREST represents an RLS-filtered UPDATE as an empty
              // returned row set with no error. The action must not turn that
              // into a successful manual close.
              select: () => Promise.resolve({ data: [], error: null }),
            }),
          }),
        }),
      } as unknown as typeof builder;
    };

    await expect(updateQualifierStatus(QUALIFIER_ID, 'completed')).resolves.toEqual({
      success: false,
      error: "Couldn't update this qualifier — it may have been deleted, or you may not have edit access to this team.",
    });
  });

  it('90812 refuses a player and a coach from another organisation before any update; only the qualifier’s own team’s coach can close or reopen it', async () => {
    const world = (userId: string, status = 'in_progress', selection_state = 'scoring') =>
      createFakeSupabase({
        user: { id: userId },
        tables: {
          golf_qualifiers: [{ id: QUALIFIER_ID, team_id: 'team-1', status, selection_state }],
          golf_coaches: [
            { id: 'coach-1', user_id: 'u-coach', organization_id: 'org-1' },
            { id: 'coach-2', user_id: 'u-rival', organization_id: 'org-2' },
            // Same organisation, another team: the old organisation gate let this coach through (audit 2026-12-02, P2 9).
            { id: 'coach-3', user_id: 'u-neighbour', organization_id: 'org-1' },
          ],
          golf_teams: [{ id: 'team-1', organization_id: 'org-1' }],
        },
        rpc: staffs({ 'u-coach': 'coach-1' }),
      });
    for (const userId of ['u-player', 'u-rival', 'u-neighbour']) {
      fake = world(userId);
      for (const status of ['completed', 'in_progress'] as const) {
        await expect(updateQualifierStatus(QUALIFIER_ID, status)).resolves.toEqual({ success: false, error: 'Unauthorized' });
      }
      const row = (await fake.from('golf_qualifiers').select('status').eq('id', QUALIFIER_ID).single()).data as { status: string };
      expect([userId, row.status]).toEqual([userId, 'in_progress']);
    }
    fake = world('u-coach');
    await expect(updateQualifierStatus(QUALIFIER_ID, 'completed')).resolves.toEqual({ success: true, data: undefined });
    const closed = (await fake.from('golf_qualifiers').select('status').eq('id', QUALIFIER_ID).single()).data as { status: string };
    expect(closed.status).toBe('completed');
  });

  it('Q13: a started qualifier never goes back to upcoming, and a confirmed squad keeps it completed until the squad is reopened', async () => {
    const world = (status: string, selection_state: string) =>
      createFakeSupabase({
        user: { id: 'u-coach' },
        tables: { golf_qualifiers: [{ id: QUALIFIER_ID, team_id: 'team-1', status, selection_state }] },
        rpc: staffs({ 'u-coach': 'coach-1' }),
      });
    const statusNow = async () => ((await fake.from('golf_qualifiers').select('status').eq('id', QUALIFIER_ID).single()).data as { status: string }).status;

    fake = world('in_progress', 'scoring');
    await expect(updateQualifierStatus(QUALIFIER_ID, 'upcoming')).resolves.toEqual({ success: false, error: 'A qualifier that has started can’t go back to upcoming.' });
    expect(await statusNow()).toBe('in_progress');

    fake = world('completed', 'selected');
    await expect(updateQualifierStatus(QUALIFIER_ID, 'in_progress')).resolves.toEqual({ success: false, error: 'The squad is confirmed. Reopen the squad first.' });
    expect(await statusNow()).toBe('completed');

    fake = world('completed', 'closed');
    await expect(updateQualifierStatus(QUALIFIER_ID, 'in_progress')).resolves.toEqual({ success: true, data: undefined });
    expect(await statusNow()).toBe('in_progress');

    // The same status is a no-op that succeeds.
    await expect(updateQualifierStatus(QUALIFIER_ID, 'in_progress')).resolves.toEqual({ success: true, data: undefined });
  });
});
