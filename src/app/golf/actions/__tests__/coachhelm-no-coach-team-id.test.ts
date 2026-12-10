import { describe, it, expect, vi, beforeEach } from 'vitest';

/**
 * The roster sweep logs "[triggerPlayerInsightsAfterRound] Coach not found for
 * team organization" every night, and the row named no team. An operator had
 * to search every roster to find which team has players but no coach. The
 * owner lookup already knows the team, so the Bridge row must carry it, along
 * with the player the run was for.
 *
 * Runs the real action file and the real observed wrapper; only the owner
 * lookup, the database clients and the logger are stubbed.
 */
const mocks = vi.hoisted(() => ({
  resolveEngineOwner: vi.fn(),
  logServerError: vi.fn(async (..._args: unknown[]) => {}),
  logServerEvent: vi.fn(async (..._args: unknown[]) => {}),
  logServerException: vi.fn(async (..._args: unknown[]) => {}),
}));

vi.mock('@/lib/coachhelm/engine-owner', () => ({ resolveEngineOwner: mocks.resolveEngineOwner }));
vi.mock('@/lib/server-error-logger', () => ({
  logServerError: mocks.logServerError,
  logServerEvent: mocks.logServerEvent,
  logServerException: mocks.logServerException,
}));
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({}) }));
vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(async () => ({ auth: { getUser: async () => ({ data: { user: null } }) } })),
}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

import '@/app/golf/actions/insights-coachhelm';
import { triggerPlayerInsightsAfterRound } from '@/lib/coachhelm/core/trigger-insights-bridge';
import { __resetEmitThrottleForTests } from '@/lib/admin/emit-throttle';

const TEAM = '00000000-0000-4000-8000-0000000000aa';
const PLAYER = 'player-7';

describe('engine_no_coach names the team to repair', () => {
  beforeEach(() => {
    mocks.resolveEngineOwner.mockReset();
    mocks.logServerError.mockClear();
    __resetEmitThrottleForTests();
  });

  it.each([
    ['no_coach', 'Coach not found for team organization'],
    ['no_org', 'Team organization not found'],
  ] as const)('%s: the warning carries the team id and the player id', async (kind, message) => {
    mocks.resolveEngineOwner.mockResolvedValue({ kind, teamId: TEAM });

    const result = await triggerPlayerInsightsAfterRound(PLAYER);

    expect(result).toMatchObject({ success: false, code: 'engine_no_coach', error: message, details: { teamId: TEAM } });
    expect(mocks.logServerError).toHaveBeenCalledTimes(1);
    const [logged, context] = mocks.logServerError.mock.calls[0]!;
    expect(logged).toBe(message);
    expect(context).toMatchObject({
      action: 'triggerPlayerInsightsAfterRound',
      teamId: TEAM,
      playerId: PLAYER,
      errorCode: 'engine_no_coach',
    });
  });
});
