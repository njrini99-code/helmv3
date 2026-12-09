import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

/**
 * Middleware verifies the session with `getClaims()` (ES256, checked locally against cached public keys) so a page
 * load does not call the auth server. These cases pin that: a valid token decides the request with no `getUser()`
 * call, and an unreachable key set falls back to the transient-tolerant `getUser()` path.
 */

const mockGetClaims = vi.fn();
const mockGetUser = vi.fn();

vi.mock('@supabase/ssr', () => ({
  createServerClient: vi.fn(() => ({
    auth: { getClaims: mockGetClaims, getUser: mockGetUser, getSession: vi.fn(async () => ({ data: { session: null } })), signOut: vi.fn() },
    from: vi.fn(),
  })),
}));

import { updateSession } from '@/lib/supabase/middleware';

const request = (path: string, cookie?: string) =>
  new NextRequest(`https://app.example.com${path}`, {
    headers: new Headers({ 'user-agent': 'Mozilla/5.0 (test)', ...(cookie ? { cookie } : {}) }),
  });

const nowSec = () => Math.floor(Date.now() / 1000);

describe('updateSession verifies with getClaims', () => {
  beforeEach(() => {
    mockGetClaims.mockReset();
    mockGetUser.mockReset();
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://xyz.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-key');
    vi.stubEnv('SUPER_ADMIN_USER_IDS', 'admin-1');
  });
  afterEach(() => vi.unstubAllEnvs());

  it('bounces a signed-in visitor off /golf/login without calling the auth server', async () => {
    mockGetClaims.mockResolvedValue({
      data: { claims: { sub: 'user-1', iat: nowSec(), amr: [{ method: 'password', timestamp: nowSec() - 60 }] } },
      error: null,
    });
    const res = await updateSession(request('/golf/login', `sb_last_activity=${Date.now()}`));
    expect(new URL(res.headers.get('location') as string).pathname).toBe('/golf/dashboard');
    expect(mockGetUser).not.toHaveBeenCalled();
  });

  it('sends a visitor with no token on a protected page to sign-in', async () => {
    mockGetClaims.mockResolvedValue({ data: null, error: null });
    const res = await updateSession(request('/golf/dashboard'));
    expect(new URL(res.headers.get('location') as string).pathname).toBe('/golf/login');
    expect(mockGetUser).not.toHaveBeenCalled();
  });

  it('falls back to getUser when the keys cannot be fetched', async () => {
    mockGetClaims.mockResolvedValue({ data: null, error: { name: 'AuthRetryableFetchError', message: 'fetch failed' } });
    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-1', last_sign_in_at: new Date().toISOString() } }, error: null });
    const res = await updateSession(request('/golf/login', `sb_last_activity=${Date.now()}`));
    expect(mockGetUser).toHaveBeenCalled();
    expect(new URL(res.headers.get('location') as string).pathname).toBe('/golf/dashboard');
  });
});
