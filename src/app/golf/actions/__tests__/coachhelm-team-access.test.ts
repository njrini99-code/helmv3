import { describe, it, expect, vi, beforeEach } from 'vitest';

/**
 * CH-8217: the Settings › CoachHelm "For the whole team" row disappeared for staffed coaches, and a head coach could
 * read as an assistant. The access check matched the coach row's organization to the team's, which RLS and the
 * coach row's own organization do not always allow (Forbidden for a staffed coach), and the head-coach RPC's error
 * was read as "not the head coach". The check now asks what RLS gates on (the staffing row) and reads every error:
 * a check that could not run is a failure, logged, never "Forbidden" and never "an assistant".
 *
 * Runs the real action file; the database client, the logger and the observed wrapper are stubbed.
 */
type Res = { data: unknown; error: unknown };
const state = vi.hoisted(() => ({
  user: { data: { user: { id: 'u-1' } as { id: string } | null }, error: null as unknown },
  tables: {} as Record<string, Res>,
  rpc: { data: true, error: null } as Res,
}));
const mocks = vi.hoisted(() => ({
  logServerError: vi.fn(async (..._args: unknown[]) => {}),
  logServerEvent: vi.fn(async (..._args: unknown[]) => {}),
}));

vi.mock('@/lib/server-error-logger', () => ({ logServerError: mocks.logServerError, logServerEvent: mocks.logServerEvent, logServerException: vi.fn() }));
vi.mock('@/lib/admin/observed-action', () => ({ withAdminObserved: (_n: string, _o: unknown, fn: unknown) => fn }));
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({}) }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(async () => ({
    auth: { getUser: async () => state.user },
    from: (table: string) => {
      const chain = {
        select: () => chain,
        eq: () => chain,
        maybeSingle: async () => state.tables[table] ?? { data: null, error: null },
      };
      return chain;
    },
    rpc: async () => state.rpc,
  })),
}));

import { getTeamCoachHelmAccess } from '@/app/golf/actions/insights-coachhelm';

const staffed = () => ({
  golf_coaches: { data: { id: 'c-1' }, error: null },
  golf_team_coach_staff: { data: { id: 's-1' }, error: null },
});

describe('80804 CH-8217 the team CoachHelm access check', () => {
  beforeEach(() => {
    state.user = { data: { user: { id: 'u-1' } }, error: null };
    state.tables = staffed();
    state.rpc = { data: true, error: null };
    mocks.logServerError.mockClear();
  });

  it('CH-8217 a staffed head coach is the head coach, whatever organization their coach row names', async () => {
    await expect(getTeamCoachHelmAccess('t1')).resolves.toEqual({ success: true, isHeadCoach: true });
    expect(mocks.logServerError).not.toHaveBeenCalled();
  });

  it('CH-8217 a staffed assistant is an assistant', async () => {
    state.rpc = { data: false, error: null };
    await expect(getTeamCoachHelmAccess('t1')).resolves.toEqual({ success: true, isHeadCoach: false });
  });

  it('CH-8217 a coach not on the team staff is refused', async () => {
    state.tables = { ...staffed(), golf_team_coach_staff: { data: null, error: null } };
    await expect(getTeamCoachHelmAccess('t1')).resolves.toMatchObject({ success: false, error: 'Forbidden' });
    expect(mocks.logServerError).not.toHaveBeenCalled();
  });

  it.each([
    ['the head-coach check', () => (state.rpc = { data: null, error: { message: 'rpc down' } }), 'head coach'],
    ['the staff read', () => (state.tables = { ...staffed(), golf_team_coach_staff: { data: null, error: { message: 'boom' } } }), 'staff'],
    ['the coach read', () => (state.tables = { ...staffed(), golf_coaches: { data: null, error: { message: 'boom' } } }), 'coach'],
    ['the user read', () => (state.user = { data: { user: null }, error: { name: 'AuthApiError', status: 500, message: 'down' } }), 'user'],
  ])('CH-8217 when %s fails, the check fails and is logged, never "Forbidden" and never an assistant', async (_name, arrange, read) => {
    arrange();
    const result = await getTeamCoachHelmAccess('t1');
    expect(result).toEqual({ success: false, isHeadCoach: false, error: 'Could not check your access to this team' });
    expect(mocks.logServerError).toHaveBeenCalledWith(
      expect.stringContaining(`the ${read} read failed`),
      expect.objectContaining({ action: 'insights.teamCoachHelmAccess', extra: { teamId: 't1', read } }),
    );
  });

  it('CH-8217 a signed-out caller is not authenticated, not a failed check', async () => {
    state.user = { data: { user: null }, error: null };
    await expect(getTeamCoachHelmAccess('t1')).resolves.toMatchObject({ success: false, error: 'Not authenticated' });
    expect(mocks.logServerError).not.toHaveBeenCalled();
  });
});
