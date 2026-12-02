// The signed-in launcher (signed-in.mjs) starts a dev server against staging. These pin the two things that keep it
// safe: the server's environment names staging and carries no key from the env files, and the tab list follows the
// shell's own nav.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { clubhouseTabs, SESSIONS, stagingEnv } from '../signed-in.mjs';
import { PROD_REF, STAGING_REF } from '../staging-guard.mjs';

let root;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'signed-in-'));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('stagingEnv', () => {
  it('points at staging, blanks every key the env files set, and sets only staging\u2019s own server key', () => {
    writeFileSync(
      join(root, '.env.development.local'),
      [`NEXT_PUBLIC_SUPABASE_URL=https://${PROD_REF}.supabase.co`, 'SUPABASE_SERVICE_ROLE_KEY=x', 'RESEND_API_KEY=x', 'ANTHROPIC_API_KEY=x'].join('\n'),
    );
    const env = stagingEnv({ pub: 'sb_publishable_test', secret: 'sb_secret_staging' }, { PATH: '/bin' }, root);
    expect(env.NEXT_PUBLIC_SUPABASE_URL).toBe(`https://${STAGING_REF}.supabase.co`);
    expect(env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY).toBe('sb_publishable_test');
    for (const k of ['SUPABASE_SERVICE_ROLE_KEY', 'RESEND_API_KEY', 'ANTHROPIC_API_KEY']) expect(env[k]).toBe('');
    expect(env.SUPABASE_SECRET_KEY).toBe('sb_secret_staging');
    expect(JSON.stringify(env)).not.toContain(PROD_REF);
    expect(env.PATH).toBe('/bin');
  });

  it('refuses when a server key would reach the dev server from the shell', () => {
    expect(() => stagingEnv({ pub: 'pub', secret: 's' }, { SUPABASE_SERVICE_ROLE_KEY: 'from-shell' }, root)).toThrow(/SUPABASE_SERVICE_ROLE_KEY would reach/);
    expect(() => stagingEnv({ pub: 'pub' }, { SUPABASE_SECRET_KEY: 'prod-from-shell' }, root)).toThrow(/SUPABASE_SECRET_KEY would reach/);
  });
});

describe('clubhouseTabs', () => {
  it('lists each dashboard tab once, without query strings', () => {
    const nav = `
      { id: 'home', label: 'Home', href: '/golf/dashboard', icon: House },
      { id: 'stats', label: 'Stats', href: '/golf/dashboard/stats', icon: X },
      { id: 'stats', label: 'My stats', href: '/golf/dashboard/stats', icon: X },
      { id: 'x', label: 'X', href: '/golf/dashboard/team-hub?tab=tasks', icon: X },
      { id: 'y', label: 'Y', href: 'https://maps.apple.com/', icon: X },`;
    expect(clubhouseTabs(nav)).toEqual(['/golf/dashboard', '/golf/dashboard/stats', '/golf/dashboard/team-hub']);
  });

  it('finds the real tabs in the shell nav', () => {
    const tabs = clubhouseTabs();
    for (const t of ['/golf/dashboard', '/golf/dashboard/calendar', '/golf/dashboard/messages', '/golf/dashboard/practice', '/golf/dashboard/settings']) expect(tabs).toContain(t);
  });
});

describe('SESSIONS', () => {
  it('gives every browser its own session file', () => {
    expect(new Set(SESSIONS.map((s) => s.out)).size).toBe(SESSIONS.length);
  });
});
