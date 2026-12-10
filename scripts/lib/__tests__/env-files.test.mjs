import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import {
  buildStagingEnv, effectiveSupabaseUrl, namesProduction, PROD_REF, serializeEnv, STAGING_URL,
} from '../env-files.mjs';

const PROD_URL = `https://${PROD_REF}.supabase.co`;
const keys = { pub: 'sb_publishable_staging', secret: 'sb_secret_staging' };
const prodSet = {
  NEXT_PUBLIC_SUPABASE_URL: PROD_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'prod-anon',
  SUPABASE_SERVICE_ROLE_KEY: 'prod-service',
  SUPABASE_URL: PROD_URL,
  ANTHROPIC_API_KEY: 'sk-ant',
  NEXT_PUBLIC_APP_URL: 'http://localhost:3000',
  CRON_SECRET: 'cron',
  RESEND_API_KEY: 're_live',
  OPS_DIGEST_TO: 'ops@example.com',
  GMAIL_SA_PRIVATE_KEY: 'pk',
  VAPID_PRIVATE_KEY: 'vapid',
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: 'vapid-public',
  KV_REST_API_URL: 'https://kv',
  REDIS_URL: 'redis://x',
  INNGEST_EVENT_KEY: 'inngest',
  GITHUB_ISSUES_TOKEN: 'gh',
  VERCEL_OIDC_TOKEN: 'oidc',
  SENTRY_AUTH_TOKEN: 'sentry',
  GOLFHELM_COACH_EMAIL: 'coach@example.com',
  GOLFHELM_COACH_PASSWORD: 'pw',
  DEMO_COACH_PASSWORD: 'pw',
};

describe('buildStagingEnv', () => {
  it('replaces every Supabase key with staging and keeps keys that reach no production system', () => {
    const { entries } = buildStagingEnv(prodSet, keys);
    expect(entries.NEXT_PUBLIC_SUPABASE_URL).toBe(STAGING_URL);
    expect(entries.SUPABASE_URL).toBe(STAGING_URL);
    expect(entries.NEXT_PUBLIC_SUPABASE_ANON_KEY).toBe(keys.pub);
    expect(entries.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY).toBe(keys.pub);
    expect(entries.SUPABASE_SERVICE_ROLE_KEY).toBe(keys.secret);
    expect(entries.SUPABASE_SECRET_KEY).toBe(keys.secret);
    expect(entries.ANTHROPIC_API_KEY).toBe('sk-ant');
    expect(entries.NEXT_PUBLIC_VAPID_PUBLIC_KEY).toBe('vapid-public');
    expect(entries.CRON_SECRET).toBe('cron');
    expect(namesProduction(entries)).toBe(false);
  });

  it('leaves out email, push, production stores, outside-service tokens and production accounts', () => {
    const { entries, dropped } = buildStagingEnv(prodSet, keys);
    const gone = ['RESEND_API_KEY', 'OPS_DIGEST_TO', 'GMAIL_SA_PRIVATE_KEY', 'VAPID_PRIVATE_KEY', 'KV_REST_API_URL',
      'REDIS_URL', 'INNGEST_EVENT_KEY', 'GITHUB_ISSUES_TOKEN', 'VERCEL_OIDC_TOKEN', 'SENTRY_AUTH_TOKEN',
      'GOLFHELM_COACH_EMAIL', 'GOLFHELM_COACH_PASSWORD', 'DEMO_COACH_PASSWORD'];
    for (const k of gone) expect(entries).not.toHaveProperty(k);
    expect(dropped).toEqual([...gone].sort());
  });

  it('refuses when a kept value still names production', () => {
    expect(() => buildStagingEnv({ ...prodSet, HELM_SOME_URL: PROD_URL }, keys)).toThrow(/HELM_SOME_URL/);
  });

  it('refuses without both staging keys', () => {
    expect(() => buildStagingEnv(prodSet, { pub: 'x' })).toThrow(/staging keys/);
  });
});

describe('serializeEnv', () => {
  it('writes values that read back unchanged, header first', () => {
    const text = serializeEnv({ A: 'plain', B: 'with spaces = and #hash', C: 'line1\nline2' }, ['STAGING']);
    expect(text.startsWith('# STAGING\n')).toBe(true);
    expect(parseEnv(text)).toEqual({ A: 'plain', B: 'with spaces = and #hash', C: 'line1\nline2' });
  });

  it('refuses a value that would not read back', () => {
    expect(() => serializeEnv({ Q: 'a "quoted" word' })).toThrow(/Q/);
  });
});

describe('effectiveSupabaseUrl', () => {
  let root;
  beforeEach(() => { root = mkdtempSync(join(tmpdir(), 'env-files-')); });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it('reads the files in next dev order: .env.development.local over .env.local', () => {
    writeFileSync(join(root, '.env.local'), `NEXT_PUBLIC_SUPABASE_URL=${STAGING_URL}\n`);
    expect(effectiveSupabaseUrl(root, {})).toEqual({ url: STAGING_URL, from: '.env.local' });
    writeFileSync(join(root, '.env.development.local'), `NEXT_PUBLIC_SUPABASE_URL=${PROD_URL}\n`);
    expect(effectiveSupabaseUrl(root, {})).toEqual({ url: PROD_URL, from: '.env.development.local' });
  });

  it('lets the shell environment win, as Next does', () => {
    writeFileSync(join(root, '.env.local'), `NEXT_PUBLIC_SUPABASE_URL=${STAGING_URL}\n`);
    expect(effectiveSupabaseUrl(root, { NEXT_PUBLIC_SUPABASE_URL: PROD_URL }).from).toBe('the shell environment');
  });

  it('never reads the production set, which Next does not load', () => {
    writeFileSync(join(root, '.env.dev-prod.local'), `NEXT_PUBLIC_SUPABASE_URL=${PROD_URL}\n`);
    expect(effectiveSupabaseUrl(root, {}).url).toBe('');
  });
});
