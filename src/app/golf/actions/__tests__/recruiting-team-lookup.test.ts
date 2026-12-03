import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeSupabase } from '@/test/fixtures/fake-supabase';

/**
 * CH-14201 / CH-14306. The recruiting actions resolved the coach's team as a team id or null, so a lookup that failed
 * read as "no team" and the page told a coach with a team to join one. The lookup is now three ways: a failed one
 * carries no errorCode (the page draws the list that didn't load, with Try again), and only a coach with genuinely no
 * team gets `no_team`.
 */
const mocks = vi.hoisted(() => ({
  resolveTeam: vi.fn(),
  logServerError: vi.fn(async (..._args: unknown[]) => {}),
  client: null as unknown,
}));

vi.mock('@/lib/server-error-logger', () => ({ logServerError: mocks.logServerError }));
vi.mock('@/lib/admin/observed-action', () => ({ withAdminObserved: (_n: string, _o: unknown, fn: unknown) => fn }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/observability/supabase/observe-storage', () => ({ observeStorageResult: vi.fn() }));
vi.mock('@/lib/golf/dashboard-request-cache', () => ({ resolveCoachActiveTeamForRequest: mocks.resolveTeam }));
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => mocks.client }));

import { getRecruits } from '@/app/golf/actions/recruiting';

function world(queryErrors?: Record<string, unknown>) {
  mocks.client = createFakeSupabase({
    user: { id: 'user-1' },
    tables: {
      golf_coaches: [{ id: 'coach-1', user_id: 'user-1', organization_id: 'org-1' }],
      golf_recruits: [{ id: 'rec-1', team_id: 'team-1', first_name: 'Ellie', status: 'recruiting', updated_at: '2026-11-01T00:00:00Z' }],
    },
    queryErrors,
  });
}

beforeEach(() => {
  mocks.resolveTeam.mockReset();
  mocks.logServerError.mockClear();
  world();
});

describe('the recruiting team lookup', () => {
  it('CH-14201 a team lookup that failed is a failure with no errorCode, never no team', async () => {
    mocks.resolveTeam.mockResolvedValue({ status: 'failed' });
    const result = await getRecruits();
    expect(result).toEqual({ success: false, error: 'Could not check your team. Try again.', errorCode: undefined });
  });

  it('CH-14201 a coach read that failed is logged and is a failure, never "no coach profile"', async () => {
    world({ golf_coaches: { code: '57014', message: 'statement timeout' } });
    const result = await getRecruits();
    expect(result).toMatchObject({ success: false, error: 'Could not check your team. Try again.' });
    expect(result.errorCode).toBeUndefined();
    expect(mocks.logServerError).toHaveBeenCalledWith(expect.stringContaining('the coach read failed'), expect.objectContaining({ action: 'recruiting.resolveCoachAndTeam' }));
    expect(mocks.resolveTeam).not.toHaveBeenCalled();
  });

  it('CH-14306 a coach with genuinely no team is no_team', async () => {
    mocks.resolveTeam.mockResolvedValue({ status: 'none' });
    await expect(getRecruits()).resolves.toEqual({ success: false, error: 'No team found for coach', errorCode: 'no_team' });
  });

  it('a coach on a team gets that team’s prospects', async () => {
    mocks.resolveTeam.mockResolvedValue({ status: 'ok', teamId: 'team-1' });
    const result = await getRecruits();
    expect(result.success).toBe(true);
    expect(mocks.resolveTeam).toHaveBeenCalledWith('org-1', 'coach-1');
  });
});
