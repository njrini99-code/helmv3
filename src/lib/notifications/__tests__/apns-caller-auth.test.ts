/**
 * Reproduces the 2026-11-30 02:00 UTC push failure: after send-apns-push v7
 * went live, both roster-sweep pushes were answered 403 in 0-1 ms, before
 * Apple was asked. The edge log shows the caller was supabase-js/2.118 in Node
 * holding the new `sb_secret_` key, which supabase-js sends as both `apikey`
 * and `Authorization: Bearer`. v7's gate only accepted a bearer JWT with
 * `role: service_role`, so the server's own key was refused.
 */
import { describe, expect, it } from 'vitest';
import {
  describeCaller,
  isServerCaller,
  trustedServerKeys,
} from '../../../../supabase/functions/send-apns-push/caller-auth';

const SECRET = 'sb_secret_TESTONLY_aaaaaaaaaaaaaaaaaaaaaaaa';
const OTHER_SECRET = 'sb_secret_TESTONLY_bbbbbbbbbbbbbbbbbbbbbbbb';
const PUBLISHABLE = 'sb_publishable_TESTONLY_cccccccccccccccc';

function jwt(payload: Record<string, unknown>): string {
  const enc = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
  return `${enc({ alg: 'HS256', typ: 'JWT' })}.${enc(payload)}.c2ln`;
}

const LEGACY_SERVICE = jwt({ role: 'service_role', iss: 'supabase' });
const ANON = jwt({ role: 'anon', iss: 'supabase' });
const USER = jwt({ role: 'authenticated', sub: 'u1' });

const env = { secretKeysJson: JSON.stringify({ default: SECRET }), legacyServiceRoleKey: LEGACY_SERVICE };

function h(headers: Record<string, string>) {
  return new Headers(headers);
}

/** The v7 gate as deployed, kept here to show the failing case. */
function v7Gate(headers: Headers): boolean {
  const auth = headers.get('Authorization') ?? '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  try {
    const b64 = (parts[1] ?? '').replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4))).role === 'service_role';
  } catch {
    return false;
  }
}

describe('send-apns-push caller gate', () => {
  const productionCall = h({ apikey: SECRET, Authorization: `Bearer ${SECRET}` });

  it('reproduces the failure: v7 refused the server calling with its secret key', () => {
    expect(v7Gate(productionCall)).toBe(false);
  });

  it('accepts the server calling with its secret key (the production case)', () => {
    expect(isServerCaller(productionCall, env)).toBe(true);
  });

  it('accepts the secret key in apikey alone, whatever the gateway puts in Authorization', () => {
    expect(isServerCaller(h({ apikey: SECRET }), env)).toBe(true);
    expect(isServerCaller(h({ apikey: SECRET, Authorization: `Bearer ${jwt({ role: 'whatever' })}` }), env)).toBe(true);
  });

  it('still accepts the legacy service-role key and a verified service-role JWT', () => {
    expect(isServerCaller(h({ apikey: LEGACY_SERVICE, Authorization: `Bearer ${LEGACY_SERVICE}` }), env)).toBe(true);
    expect(isServerCaller(h({ Authorization: `Bearer ${jwt({ role: 'service_role' })}` }), {})).toBe(true);
  });

  it('refuses the anon key, publishable keys, user sessions and nothing at all', () => {
    expect(isServerCaller(h({ apikey: ANON, Authorization: `Bearer ${ANON}` }), env)).toBe(false);
    expect(isServerCaller(h({ apikey: PUBLISHABLE, Authorization: `Bearer ${PUBLISHABLE}` }), env)).toBe(false);
    expect(isServerCaller(h({ apikey: PUBLISHABLE, Authorization: `Bearer ${USER}` }), env)).toBe(false);
    expect(isServerCaller(h({}), env)).toBe(false);
  });

  it('refuses a secret key that is not one of this project’s', () => {
    expect(isServerCaller(h({ apikey: OTHER_SECRET, Authorization: `Bearer ${OTHER_SECRET}` }), env)).toBe(false);
  });

  it('trusts nothing from missing or malformed key env', () => {
    expect(trustedServerKeys({})).toEqual([]);
    expect(trustedServerKeys({ secretKeysJson: 'not json' })).toEqual([]);
    expect(trustedServerKeys({ secretKeysJson: JSON.stringify({ default: PUBLISHABLE }) })).toEqual([]);
    expect(trustedServerKeys({ legacyServiceRoleKey: ANON })).toEqual([]);
    expect(isServerCaller(productionCall, { secretKeysJson: 'not json' })).toBe(false);
  });

  it('describes a refused caller by credential type only, never the key itself', () => {
    const d = describeCaller(productionCall, env);
    expect(d).toEqual({ bearer: 'secret_key', apikey: 'secret_key', trustedKeyCount: 2 });
    expect(JSON.stringify(d)).not.toContain('TESTONLY');
    expect(describeCaller(h({ Authorization: `Bearer ${ANON}` }), env)).toEqual({
      bearer: 'jwt:anon',
      apikey: 'none',
      trustedKeyCount: 2,
    });
  });
});
