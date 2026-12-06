import { describeError } from '@/lib/utils/describe-error';

/** Longer than a cold boot (about 5–10 s seen), short of the function's limit. */
const PING_TIMEOUT_MS = 20_000;

/**
 * Ask for `/warm` (src/app/warm/page.tsx) so the page function keeps a booted instance
 * (src/app/api/cron/warm-pages/route.ts says why). Only a 200 from the page counts. Never throws: a failed or slow ping is
 * reported, not raised.
 */
export async function pingWarmPage(origin: string, fetchImpl: typeof fetch = fetch) {
  const started = Date.now();
  try {
    const res = await fetchImpl(new URL('/warm', origin), {
      cache: 'no-store',
      // A redirect means the ping reached something other than the page (a domain or protection hop): not warm.
      redirect: 'manual',
      headers: { 'user-agent': 'helm-warm-pages/1.0' },
      signal: AbortSignal.timeout(PING_TIMEOUT_MS),
    });
    return { ok: res.status === 200, status: res.status, ms: Date.now() - started };
  } catch (error) {
    return { ok: false, status: 0, ms: Date.now() - started, error: describeError(error) };
  }
}
