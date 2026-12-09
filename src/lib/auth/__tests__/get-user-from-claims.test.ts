import { describe, expect, it, vi } from 'vitest';
import { getUserFromClaimsResilient, userFromClaims } from '../resilient-get-user';

const claims = {
  sub: 'u-1',
  email: 'coach@example.com',
  role: 'authenticated',
  iat: 1_765_000_000,
  amr: [{ method: 'password', timestamp: 1_764_990_000 }, { method: 'otp', timestamp: 1_764_995_000 }],
  app_metadata: { provider: 'email' },
  user_metadata: { is_demo: true },
};

function client(getClaims?: () => Promise<unknown>, getUser = vi.fn()) {
  return {
    auth: {
      ...(getClaims ? { getClaims } : {}),
      getUser,
      getSession: vi.fn(async () => ({ data: { session: null } })),
    },
  } as never;
}

describe('userFromClaims', () => {
  it('maps a verified token to the fields the gates read; sign-in time is the latest amr entry', () => {
    expect(userFromClaims(claims)).toEqual({
      id: 'u-1',
      email: 'coach@example.com',
      role: 'authenticated',
      app_metadata: { provider: 'email' },
      user_metadata: { is_demo: true },
      last_sign_in_at: new Date(1_764_995_000 * 1000).toISOString(),
    });
  });

  it('falls back to iat when the token carries no amr, and refuses a token with no subject', () => {
    expect(userFromClaims({ sub: 'u-2', iat: 1_765_000_000 })?.last_sign_in_at).toBe(new Date(1_765_000_000_000).toISOString());
    expect(userFromClaims({ email: 'x@example.com' })).toBeNull();
  });
});

describe('getUserFromClaimsResilient', () => {
  it('uses the locally verified claims and never calls the auth server', async () => {
    const getUser = vi.fn();
    const out = await getUserFromClaimsResilient(client(async () => ({ data: { claims }, error: null }), getUser));
    expect(out).toEqual({ user: expect.objectContaining({ id: 'u-1' }), degraded: false });
    expect(getUser).not.toHaveBeenCalled();
  });

  it('reads no token as signed out, and an invalid token as signed out', async () => {
    expect(await getUserFromClaimsResilient(client(async () => ({ data: null, error: null })))).toEqual({ user: null, degraded: false });
    const invalid = { name: 'AuthInvalidJwtError', status: 401, message: 'invalid JWT' };
    expect(await getUserFromClaimsResilient(client(async () => ({ data: null, error: invalid })))).toEqual({ user: null, degraded: false });
  });

  it('falls back to getUser when the keys or the auth server are unreachable', async () => {
    const getUser = vi.fn(async () => ({ data: { user: { id: 'u-1' } }, error: null }));
    const transient = { name: 'AuthRetryableFetchError', message: 'fetch failed' };
    const out = await getUserFromClaimsResilient(client(async () => ({ data: null, error: transient }), getUser));
    expect(getUser).toHaveBeenCalledTimes(1);
    expect(out.user?.id).toBe('u-1');
  });

  it('falls back to getUser when getClaims throws or the client has none', async () => {
    const getUser = vi.fn(async () => ({ data: { user: { id: 'u-3' } }, error: null }));
    expect((await getUserFromClaimsResilient(client(async () => { throw new Error('boom'); }, getUser))).user?.id).toBe('u-3');
    expect((await getUserFromClaimsResilient(client(undefined, getUser))).user?.id).toBe('u-3');
  });
});
