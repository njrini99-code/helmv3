import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';

/**
 * The daily demo cron: it puts the shared demo login back to its configured email and password, and nothing else. A
 * login it cannot find, or a restore that fails, is logged and never fails the run.
 */

const mocks = vi.hoisted(() => ({
  creds: { email: 'Demo-Coach@helm.test', password: 'pw-0123456789abcdef' } as { email: string; password: string } | null,
  user: { data: { id: 'demo-user' } as { id: string } | null, error: null as { message: string } | null },
  updateUserById: vi.fn(async (..._a: unknown[]) => ({ error: null as { message: string } | null })),
  lookups: [] as Array<{ table: string; column: string; value: unknown }>,
  inserted: [] as Record<string, unknown>[],
  errors: [] as string[],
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

  it('does nothing without configured credentials', async () => {
    mocks.creds = null;
    const res = await run();
    expect(res.status).toBe(200);
    expect(mocks.lookups).toEqual([]);
    expect(mocks.updateUserById).not.toHaveBeenCalled();
  });
});
