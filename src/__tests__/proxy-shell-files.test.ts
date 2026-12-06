import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';
import { unstable_doesMiddlewareMatch } from 'next/experimental/testing/server';

/**
 * The app-shell files the iPhone app loads on every launch (service worker,
 * manifest, offline page) and the Sentry tunnel need no session. Running the
 * proxy on them cost a session refresh and an auth server round trip each,
 * about 2.5 s on a cold server, in front of Home (3 Dec 2026). The matcher
 * leaves them out, and the proxy skips session work for them if one gets past.
 * Pages, look-alike paths and other assets still run the proxy.
 */
const updateSession = vi.hoisted(() => vi.fn());
vi.mock('@/lib/supabase/middleware', () => ({ updateSession }));
vi.mock('@sentry/nextjs', () => ({ captureException: vi.fn() }));

import { config, proxy } from '@/proxy';

const runs = (path: string) => unstable_doesMiddlewareMatch({ config, url: `https://app.example.com${path}` });

describe('src/proxy.ts — app-shell files skip the proxy', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    updateSession.mockResolvedValue(NextResponse.next());
  });

  it.each(['/sw.js', '/manifest.json', '/offline.html', '/monitoring', '/monitoring?o=1&p=2', '/monitoring/envelope', '/warm'])(
    'the matcher leaves out %s',
    (path) => {
      expect(runs(path)).toBe(false);
    },
  );

  it.each([
    '/golf/dashboard',
    '/golf/login',
    '/',
    '/products',
    '/api/ping',
    '/offline',
    '/monitoring-help',
    '/monitoringx',
    '/warmup',
    '/golf/warm',
    '/sw.jsx',
    '/manifest.json.bak',
    '/golf/sw.js',
    '/fonts/inter.woff2',
  ])('the matcher still runs the proxy for %s', (path) => {
    expect(runs(path)).toBe(true);
  });

  it.each(['/sw.js', '/manifest.json', '/offline.html', '/monitoring', '/monitoring/envelope', '/warm'])(
    'the proxy passes %s through with no session work if it is reached',
    async (path) => {
      const result = await proxy(new NextRequest(`https://app.example.com${path}`));

      expect(result.status).toBe(200);
      expect(result.headers.get('location')).toBeNull();
      expect(updateSession).not.toHaveBeenCalled();
    },
  );

  it.each(['/golf/dashboard', '/offline', '/monitoring-help'])('still runs updateSession for %s', async (path) => {
    await proxy(new NextRequest(`https://app.example.com${path}`));

    expect(updateSession).toHaveBeenCalledTimes(1);
  });
});
