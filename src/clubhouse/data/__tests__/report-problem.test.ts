import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Report a problem's email action (CH-1912): the role and user id come from the session, the words and steps are checked
 * and masked, the rate limit holds, the email goes through the ops transport to the admin alert address with no name, no
 * email and no Reply-To, and every failure is a result the sheet can weigh, never a throw. Offline: Supabase and Resend are
 * fakes, so nothing is sent.
 */
const m = vi.hoisted(() => ({
  user: null as null | { id: string; email?: string },
  coach: null as null | Record<string, unknown>,
  player: null as null | Record<string, unknown>,
  readError: null as null | { message: string },
  send: vi.fn(async (_payload: Record<string, unknown>) => ({ data: { id: 'msg-1' }, error: null as null | { message: string } })),
  rate: vi.fn(async () => ({ allowed: true, remaining: 9, resetAt: 0 })),
  logError: vi.fn(async (..._args: unknown[]) => undefined),
}));

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: m.user }, error: null }) },
    from: (table: string) => {
      const row = table === 'golf_coaches' ? m.coach : table === 'golf_players' ? m.player : null;
      const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: m.readError ? null : row, error: m.readError }) };
      return q;
    },
  }),
}));
vi.mock('@/lib/auth/rate-limit', () => ({ checkRateLimit: m.rate }));
vi.mock('@/lib/server-error-logger', () => ({ logServerError: m.logError }));
// The wrapper's own behaviour is tested where it lives; here it is the function it wraps.
vi.mock('@/lib/admin/observed-action', () => ({ withAdminObserved: (_n: string, _o: unknown, fn: unknown) => fn }));
vi.mock('resend', () => ({
  Resend: class {
    emails = { send: m.send };
  },
}));

import { emailProblemReport } from '../report-problem';
import { __resetOpsTransportForTests } from '@/lib/admin/digest/transport';

const USER = { id: '6b1f3c1e-2a7d-4b8e-9f00-1234567890ab', email: 'jo.kim@school.edu' };
const input = {
  text: '  The 7th hole shows a <9>, ask jo.kim@school.edu  ',
  page: 'P011',
  route: '/golf/dashboard/rounds',
  platform: 'ios-app',
  steps: ['open rounds', 'tap: Round 12'],
};

beforeEach(() => {
  __resetOpsTransportForTests();
  m.user = USER;
  m.coach = null;
  m.player = { id: 'player-1', onboarding_completed: true };
  m.readError = null;
  m.send.mockClear();
  m.rate.mockClear();
  m.rate.mockResolvedValue({ allowed: true, remaining: 9, resetAt: 0 });
  m.logError.mockClear();
  vi.stubEnv('OPS_DIGEST_RESEND_API_KEY', 'ops-key');
  vi.stubEnv('OPS_DIGEST_TO', 'admin@helm.test, owner@helm.test');
  vi.stubEnv('VERCEL_ENV', 'production');
  vi.stubEnv('NEXT_PUBLIC_SENTRY_RELEASE', 'abc1234');
});
afterEach(() => vi.unstubAllEnvs());

function payload(): Record<string, unknown> {
  return m.send.mock.calls[0]?.[0] as Record<string, unknown>;
}

describe('emailProblemReport', () => {
  it('refuses a caller who is not signed in, and sends nothing', async () => {
    m.user = null;
    await expect(emailProblemReport(input)).resolves.toEqual({ ok: false, reason: 'signed-out' });
    expect(m.send).not.toHaveBeenCalled();
    expect(m.rate).not.toHaveBeenCalled();
  });

  it('refuses an account with no golf coach or player profile', async () => {
    m.player = null;
    await expect(emailProblemReport(input)).resolves.toEqual({ ok: false, reason: 'signed-out' });
    expect(m.send).not.toHaveBeenCalled();
  });

  it('refuses empty text and text over 2000 characters, without counting them against the limit', async () => {
    await expect(emailProblemReport({ ...input, text: '   \n ' })).resolves.toEqual({ ok: false, reason: 'empty' });
    await expect(emailProblemReport({ ...input, text: 'x'.repeat(2001) })).resolves.toEqual({ ok: false, reason: 'too-long' });
    expect(m.rate).not.toHaveBeenCalled();
    expect(m.send).not.toHaveBeenCalled();
    await expect(emailProblemReport({ ...input, text: `  ${'x'.repeat(2000)}  ` })).resolves.toEqual({ ok: true });
  });

  it('holds ten an hour per user', async () => {
    m.rate.mockResolvedValueOnce({ allowed: false, remaining: 0, resetAt: 0 });
    await expect(emailProblemReport(input)).resolves.toEqual({ ok: false, reason: 'rate-limited' });
    expect(m.rate).toHaveBeenCalledWith(`clubhouse-report:${USER.id}`, { maxAttempts: 10, windowMs: 3_600_000 });
    expect(m.send).not.toHaveBeenCalled();
  });

  it('emails the admin alert address with the report, steps and details, masked and escaped', async () => {
    await expect(emailProblemReport(input)).resolves.toEqual({ ok: true });
    const p = payload();
    expect(p.to).toEqual(['admin@helm.test', 'owner@helm.test']);
    expect(p.subject).toBe('Problem report (Player): The 7th hole shows a <9>, ask j***@school.edu');
    const text = p.text as string;
    expect(text.startsWith('The 7th hole shows a <9>, ask j***@school.edu\n')).toBe(true);
    expect(text).toContain('1. open rounds\n2. tap: Round 12');
    for (const line of ['Role: Player', `User id: ${USER.id}`, 'Screen: P011 · /golf/dashboard/rounds', 'Platform: iOS app', 'Release: abc1234']) {
      expect(text).toContain(line);
    }
    const html = p.html as string;
    expect(html).toContain('The 7th hole shows a &lt;9&gt;');
    expect(html).not.toContain('<9>');
  });

  it('never carries the account email or a Reply-To, and ignores who the browser says sent it', async () => {
    await emailProblemReport({ ...input, name: 'Someone Else', email: 'other@x.com', role: 'coach' } as typeof input);
    const p = payload();
    expect(p.replyTo).toBeUndefined();
    expect(JSON.stringify(p)).not.toContain('jo.kim@school.edu');
    expect(JSON.stringify(p)).not.toContain('Someone Else');
    expect(JSON.stringify(p)).not.toContain('other@x.com');
    expect(p.subject).toContain('(Player)');
  });

  it('a coach reads as Coach', async () => {
    m.player = null;
    m.coach = { id: 'coach-1', onboarding_completed: true };
    await emailProblemReport(input);
    expect(payload().subject).toMatch(/^Problem report \(Coach\): /);
  });

  it('a profile read that fails still sends, as Unknown role', async () => {
    m.readError = { message: 'timeout' };
    await expect(emailProblemReport(input)).resolves.toEqual({ ok: true });
    expect(payload().subject).toMatch(/^Problem report \(Unknown role\): /);
  });

  it('drops a screen, platform or steps that do not fit, and still sends', async () => {
    await expect(
      emailProblemReport({ ...input, page: '<P1>', route: 'javascript:alert(1)', platform: 'toaster', steps: 'nope' as unknown as string[] }),
    ).resolves.toEqual({ ok: true });
    const text = payload().text as string;
    expect(text).toContain('Screen: Unknown');
    expect(text).toContain('Platform: Unknown');
    expect(text).toContain('None recorded');
  });

  it('marks a send from outside production in the subject', async () => {
    vi.stubEnv('VERCEL_ENV', 'preview');
    await emailProblemReport(input);
    expect(payload().subject).toMatch(/^\[preview\] Problem report \(Player\): /);
  });

  it('with no ops key, fails (never throws) and logs a reason without the words', async () => {
    vi.stubEnv('OPS_DIGEST_RESEND_API_KEY', '');
    await expect(emailProblemReport(input)).resolves.toEqual({ ok: false, reason: 'unavailable' });
    expect(m.send).not.toHaveBeenCalled();
    const logged = JSON.stringify(m.logError.mock.calls[0]);
    expect(logged).toContain('ops-transport-not-configured');
    expect(logged).not.toContain('7th hole');
    expect(logged).not.toContain('school.edu');
  });

  it('when Resend refuses or throws, fails without quoting its message', async () => {
    m.send.mockResolvedValueOnce({ data: null as unknown as { id: string }, error: { message: 'Invalid to admin@helm.test' } });
    await expect(emailProblemReport(input)).resolves.toEqual({ ok: false, reason: 'unavailable' });
    expect(JSON.stringify(m.logError.mock.calls[0])).not.toContain('admin@helm.test');
    m.send.mockRejectedValueOnce(new Error('network down'));
    await expect(emailProblemReport(input)).resolves.toEqual({ ok: false, reason: 'unavailable' });
  });
});
