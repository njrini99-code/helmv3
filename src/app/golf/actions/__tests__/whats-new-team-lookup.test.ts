import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * CH-13231 / CH-13385. What's new resolved the coach's team as a team id or null, so a lookup that failed told a coach
 * on a team "you aren't on a team". The lookup is now three ways: a failed one fails the action (the page says What's
 * new didn't load, with Try again), and only a coach with genuinely no team gets `noTeam`.
 */
const mocks = vi.hoisted(() => ({
  session: { coach: { id: 'coach-1', organization_id: 'org-1' as string | null } } as unknown,
  resolveTeam: vi.fn(),
  logServerError: vi.fn(async (..._args: unknown[]) => {}),
}));

vi.mock('@/lib/auth/session', () => ({ getGolfSessionProfile: vi.fn(async () => mocks.session) }));
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn(async () => ({})) }));
vi.mock('@/lib/server-error-logger', () => ({ logServerError: mocks.logServerError }));
vi.mock('@/lib/admin/observed-action', () => ({ withAdminObserved: (_n: string, _o: unknown, fn: unknown) => fn }));
vi.mock('@/lib/golf/dashboard-request-cache', () => ({ resolveCoachActiveTeamForRequest: mocks.resolveTeam }));

import { getWhatsNewForCoach } from '@/app/golf/actions/whats-new';

beforeEach(() => {
  mocks.session = { coach: { id: 'coach-1', organization_id: 'org-1' } };
  mocks.resolveTeam.mockReset();
  mocks.logServerError.mockClear();
});

describe('the What’s new team lookup', () => {
  it('CH-13231 a team lookup that failed fails the action and is logged, never noTeam', async () => {
    mocks.resolveTeam.mockResolvedValue({ status: 'failed' });
    const res = await getWhatsNewForCoach();
    expect(res).toEqual({ success: false, error: 'Could not resolve the coach’s team' });
    expect(res.noTeam).toBeUndefined();
    expect(mocks.resolveTeam).toHaveBeenCalledWith('org-1', 'coach-1');
    expect(mocks.logServerError).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ action: 'getWhatsNewForCoach.team', featureArea: 'whats-new' }));
  });

  it('CH-13385 a coach with genuinely no team gets noTeam, not a failure', async () => {
    mocks.resolveTeam.mockResolvedValue({ status: 'none' });
    await expect(getWhatsNewForCoach()).resolves.toEqual({ success: true, items: [], truncated: false, noTeam: true });
    expect(mocks.logServerError).not.toHaveBeenCalled();
  });

  it('CH-13385 a coach with no organisation gets noTeam without a lookup', async () => {
    mocks.session = { coach: { id: 'coach-1', organization_id: null } };
    await expect(getWhatsNewForCoach()).resolves.toMatchObject({ success: true, noTeam: true });
    expect(mocks.resolveTeam).not.toHaveBeenCalled();
  });
});
