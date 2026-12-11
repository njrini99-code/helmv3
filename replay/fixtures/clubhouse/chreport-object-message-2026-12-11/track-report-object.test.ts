// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@sentry/nextjs', () => ({ addBreadcrumb: vi.fn(), setTag: vi.fn() }));
vi.mock('@/lib/error-logging', () => ({ logError: vi.fn() }));
vi.mock('../signal', () => ({ currentReportSignal: () => null, noteSignalTrail: vi.fn() }));

import { logError } from '@/lib/error-logging';
import { chReport } from '../track';

/**
 * Bridge f7e01ba3 / Sentry JAVASCRIPT-NEXTJS-1NH (2026-12-11 16:45Z): the player class-day store
 * (use-class-day.ts, store "me") handed chReport the `error` of a supabase-js RPC result. That is a
 * plain PostgrestError-shaped object, not an Error, and `new Error(String(error))` turned it into
 * "Client error: [object Object]": no code, no message, nothing to act on.
 */
describe('chReport with a non-Error value', () => {
  beforeEach(() => vi.mocked(logError).mockClear());

  function reported(): Error {
    expect(logError).toHaveBeenCalledTimes(1);
    const call = vi.mocked(logError).mock.calls[0];
    if (!call) throw new Error('logError was not called');
    return call[0] as Error;
  }

  it('keeps the code and message of a Supabase error object', () => {
    chReport(
      { message: 'TypeError: Load failed', details: '', hint: '', code: '' },
      { surface: 'classes.day', action: 'read', severity: 'low', extra: { store: 'me' } },
    );
    const err = reported();
    expect(err).toBeInstanceOf(Error);
    expect(err.message).not.toContain('[object Object]');
    expect(err.message).toContain('TypeError: Load failed');
  });

  it('keeps a PostgREST code', () => {
    chReport({ code: 'PGRST301', message: 'JWT expired' }, { surface: 'classes.day', action: 'read' });
    expect(reported().message).toBe('code=PGRST301 msg=JWT expired');
  });

  it('passes a real Error through unchanged', () => {
    const original = new Error('boom');
    chReport(original, { surface: 'home.leaderboard' });
    expect(reported()).toBe(original);
  });

  it('still reports a string as its text', () => {
    chReport('plain text', { surface: 'home.leaderboard' });
    expect(reported().message).toBe('plain text');
  });
});
