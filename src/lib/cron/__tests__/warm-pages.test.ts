import { describe, expect, it, vi } from 'vitest';
import { pingWarmPage } from '../warm-pages';

describe('pingWarmPage', () => {
  it('asks the same origin for /warm, uncached, and reports the status', async () => {
    const fetchImpl = vi.fn(async () => new Response(null, { status: 200 }));
    const r = await pingWarmPage('https://helm.example', fetchImpl as unknown as typeof fetch);
    expect(r.ok).toBe(true);
    expect(r.status).toBe(200);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [URL, RequestInit];
    expect(String(url)).toBe('https://helm.example/warm');
    expect(init.cache).toBe('no-store');
    expect(init.redirect).toBe('manual');
  });

  it('reports a failed ping instead of throwing', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error('network down');
    });
    const r = await pingWarmPage('https://helm.example', fetchImpl as unknown as typeof fetch);
    expect(r).toMatchObject({ ok: false, status: 0 });
    expect(r.error).toMatch(/network down/);
  });

  it('reports a non-200 answer as not ok', async () => {
    const fetchImpl = vi.fn(async () => new Response(null, { status: 503 }));
    expect(await pingWarmPage('https://helm.example', fetchImpl as unknown as typeof fetch)).toMatchObject({ ok: false, status: 503 });
  });

  it('counts a redirect as not warm: the page function was never reached', async () => {
    const fetchImpl = vi.fn(async () => new Response(null, { status: 307, headers: { location: '/golf/login' } }));
    expect(await pingWarmPage('https://helm.example', fetchImpl as unknown as typeof fetch)).toMatchObject({ ok: false, status: 307 });
  });
});
