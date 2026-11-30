import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveSignInHref } from '@/lib/auth/golf-sign-in-logic';

/**
 * Where a super-admin's sign-in goes (owner, 2026-11-30: "why is my njrini99 account taking me to the helm admin
 * bridge"). The owner's coach account is on the super-admin allowlist, so the Bridge can let it in, and every sign-in
 * on it used to land on /admin. Now only a super-admin with no golf profile (the admin account) lands there; one who
 * is also a coach or a player signs in as that coach or player. Synthetic data only.
 */

vi.mock('next/headers', () => ({
  headers: vi.fn(async () => new Map([['x-forwarded-for', '203.0.113.9']])),
  cookies: vi.fn(async () => ({ get: () => undefined, getAll: () => [], set: vi.fn(), delete: vi.fn(), has: () => false })),
}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/auth/rate-limit', () => ({
  checkRateLimit: vi.fn(async () => ({ allowed: true, remaining: 9, resetAt: Date.now() + 60_000 })),
  resetRateLimit: vi.fn(),
  RATE_LIMITS: { LOGIN: { maxAttempts: 5, windowMs: 60_000 }, GOLF_SIGNUP: {}, PASSWORD_RESET: {} },
  formatTimeRemaining: () => '1 minute',
}));
vi.mock('@/lib/auth/account-lockout', () => ({
  recordFailedLogin: vi.fn(async () => ({ locked: false, remainingAttempts: 9 })),
  checkAccountLockout: vi.fn(async () => ({ locked: false })),
  resetLoginAttempts: vi.fn(async () => undefined),
  formatLockoutMessage: () => 'locked',
}));
const USER_ID = '11111111-1111-4111-8111-111111111111';
vi.mock('@/lib/auth/resilient-get-user', () => ({
  signInWithPasswordResilient: vi.fn(async () => ({ data: { user: { id: USER_ID, user_metadata: {} }, session: {} }, error: null })),
}));

/** What the three profile reads find for the signed-in account. */
const rows = vi.hoisted(() => ({ users: null as unknown, golf_coaches: null as unknown, golf_players: null as unknown }));
vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(async () => ({
    auth: {},
    from: (table: keyof typeof rows) => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: rows[table], error: null }) }) }),
    }),
  })),
}));
vi.mock('@/lib/golf/coach-entry-path', () => ({ resolveGolfCoachEntry: vi.fn(async () => ({ path: '/golf/dashboard', reason: 'staffed' })) }));
vi.mock('@/lib/admin-logger', () => ({ logSignup: vi.fn(async () => null), logLogin: vi.fn(async () => null), logSecurityEvent: vi.fn(async () => null) }));
vi.mock('@/lib/server-error-logger', () => ({ logServerError: vi.fn(async () => undefined), logServerException: vi.fn(async () => undefined) }));
vi.mock('@/lib/observability/golf-login-outcome', () => ({ recordLoginOutcome: vi.fn() }));
vi.mock('@/lib/observability/supabase/observe-auth', () => ({ observeAuthResult: vi.fn() }));
vi.mock('@/lib/analytics/posthog-server', () => ({ captureServer: vi.fn(async () => undefined) }));
vi.mock('@/lib/demo/config.server', () => ({ isDemoCoachEmail: () => false }));

import { loginAction } from '../auth';

const before = process.env.SUPER_ADMIN_USER_IDS;
beforeEach(() => {
  rows.users = null;
  rows.golf_coaches = null;
  rows.golf_players = null;
});
afterEach(() => {
  process.env.SUPER_ADMIN_USER_IDS = before;
});

describe('loginAction · a super-admin’s destination', () => {
  it('a super-admin who is also a coach signs in as the coach: the welcome, then the dashboard', async () => {
    process.env.SUPER_ADMIN_USER_IDS = USER_ID;
    rows.users = { role: 'coach' };
    rows.golf_coaches = { id: 'c1', onboarding_completed: true };
    const r = await loginAction('coach@school.test', 'right-password');
    expect(r.success).toBe(true);
    expect(r.redirectTo).toBe('/golf/dashboard');
    expect(resolveSignInHref(r.redirectTo, null)).toBe('/golf/welcome?next=%2Fgolf%2Fdashboard');
  });

  it('a super-admin who is also a player signs in as the player', async () => {
    process.env.SUPER_ADMIN_USER_IDS = USER_ID;
    rows.users = { role: 'player' };
    rows.golf_players = { id: 'p1', onboarding_completed: true };
    const r = await loginAction('player@school.test', 'right-password');
    expect(r.redirectTo).toBe('/golf/dashboard');
  });

  it('a super-admin with no golf profile (the admin account) lands on the Bridge', async () => {
    process.env.SUPER_ADMIN_USER_IDS = USER_ID;
    rows.users = { role: 'coach' };
    const r = await loginAction('admin@school.test', 'right-password');
    expect(r.success).toBe(true);
    expect(r.redirectTo).toBe('/admin');
  });

  it('an ordinary coach, not on the allowlist, is unchanged', async () => {
    process.env.SUPER_ADMIN_USER_IDS = '22222222-2222-4222-8222-222222222222';
    rows.users = { role: 'coach' };
    rows.golf_coaches = { id: 'c1', onboarding_completed: true };
    const r = await loginAction('coach@school.test', 'right-password');
    expect(r.redirectTo).toBe('/golf/dashboard');
  });
});
