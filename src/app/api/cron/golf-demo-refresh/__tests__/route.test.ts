import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';

/**
 * The daily demo cron: it puts the shared demo login back to its configured email and password, and nothing else. A
 * login that still signs in is left alone. A login it cannot find, or a restore that fails, is logged and never fails
 * the run.
 */

const mocks = vi.hoisted(() => ({
  creds: { email: 'Demo-Coach@helm.test', password: 'pw-0123456789abcdef' } as { email: string; password: string } | null,
  user: { data: { id: 'demo-user' } as { id: string } | null, error: null as { message: string } | null },
  updateUserById: vi.fn(async (..._a: unknown[]) => ({ error: null as { message: string } | null })),
  lookups: [] as Array<{ table: string; column: string; value: unknown }>,
  inserted: [] as Record<string, unknown>[],
  errors: [] as string[],
  signIn: { data: { session: null as object | null }, error: { message: 'Invalid login credentials' } as { message: string } | null },
  signInCalls: [] as unknown[],
  signOut: vi.fn(async (..._a: unknown[]) => ({ error: null })),
}));

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    auth: {
      signInWithPassword: async (creds: unknown) => {
        mocks.signInCalls.push(creds);
        return mocks.signIn;
      },
      signOut: mocks.signOut,
    },
  }),
}));

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: (table: string) => ({
      insert: (row: Record<string, unknown>) => {
        mocks.inserted.push(row);
        return Promise.resolve({ data: null, error: null });
      },
      select: () => ({
        eq: (column: string, value: unknown) => {
          mocks.lookups.push({ table, column, value });
          return { maybeSingle: async () => mocks.user };
        },
      }),
    }),
    auth: { admin: { updateUserById: mocks.updateUserById } },
  }),
}));
vi.mock('@/lib/server-error-logger', () => ({
  logServerEvent: vi.fn(async () => {}),
  logServerError: vi.fn(async (message: string) => {
    mocks.errors.push(message);
  }),
}));
vi.mock('@/lib/observability/cron-monitors', () => ({
  startCronCheckIn: () => null,
  finishCronCheckIn: () => {},
  flushCronCheckIn: async () => {},
}));
vi.mock('@/lib/demo/config.server', () => ({ getDemoCoachCredentials: () => mocks.creds }));

function request(secret = 'cron-secret'): NextRequest {
  return new NextRequest('https://helmsportslabs.com/api/cron/golf-demo-refresh', {
    headers: { authorization: `Bearer ${secret}` },
  });
}

async function run(secret?: string) {
  const { GET } = await import('@/app/api/cron/golf-demo-refresh/route');
  return GET(request(secret));
}

describe('GET /api/cron/golf-demo-refresh', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv('CRON_SECRET', 'cron-secret');
    mocks.creds = { email: 'Demo-Coach@helm.test', password: 'pw-0123456789abcdef' };
    mocks.user = { data: { id: 'demo-user' }, error: null };
    mocks.updateUserById.mockClear();
    mocks.lookups.length = 0;
    mocks.inserted.length = 0;
    mocks.errors.length = 0;
    mocks.signIn = { data: { session: null }, error: { message: 'Invalid login credentials' } };
    mocks.signInCalls.length = 0;
    mocks.signOut.mockClear();
    mocks.updateUserById.mockImplementation(async () => ({ error: null }));
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'pk-test');
  });
  afterEach(() => vi.unstubAllEnvs());

  it('refuses a call without the cron secret', async () => {
    const res = await run('wrong');
    expect(res.status).toBe(401);
    expect(mocks.updateUserById).not.toHaveBeenCalled();
  });

  it('puts the demo login back to its configured email and password', async () => {
    const res = await run();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(mocks.lookups).toEqual([{ table: 'users', column: 'email', value: 'demo-coach@helm.test' }]);
    expect(mocks.updateUserById).toHaveBeenCalledWith('demo-user', { email: 'Demo-Coach@helm.test', password: 'pw-0123456789abcdef' });
    expect(mocks.errors).toEqual([]);
  });

  it('logs a demo login it cannot find, and still answers ok', async () => {
    mocks.user = { data: null, error: null };
    const res = await run();
    expect(res.status).toBe(200);
    expect(mocks.updateUserById).not.toHaveBeenCalled();
    expect(mocks.errors.some((m) => m.includes('demo login not found'))).toBe(true);
  });

  it('writes nothing when the configured login still signs in', async () => {
    mocks.signIn = { data: { session: { access_token: 't' } }, error: null };
    const res = await run();
    expect(res.status).toBe(200);
    expect(mocks.signInCalls).toEqual([{ email: 'Demo-Coach@helm.test', password: 'pw-0123456789abcdef' }]);
    expect(mocks.signOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(mocks.updateUserById).not.toHaveBeenCalled();
    expect(mocks.errors).toEqual([]);
  });

  it('restores the email alone and names the setting when the configured password fails the password rule', async () => {
    mocks.updateUserById.mockImplementationOnce(async () => ({
      error: { message: 'Password should contain at least one character of each: abcdefghijklmnopqrstuvwxyz, ...', code: 'weak_password' } as { message: string },
    }));
    const res = await run();
    expect(res.status).toBe(200);
    expect(mocks.updateUserById).toHaveBeenNthCalledWith(2, 'demo-user', { email: 'Demo-Coach@helm.test' });
    expect(mocks.errors).toHaveLength(1);
    expect(mocks.errors[0]).toContain('DEMO_COACH_PASSWORD fails the Supabase password rule');
  });

  it('does nothing without configured credentials', async () => {
    mocks.creds = null;
    const res = await run();
    expect(res.status).toBe(200);
    expect(mocks.lookups).toEqual([]);
    expect(mocks.signInCalls).toEqual([]);
    expect(mocks.updateUserById).not.toHaveBeenCalled();
  });
});
