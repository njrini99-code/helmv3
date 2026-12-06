/**
 * Warm the page function, every two minutes.
 *
 * Every page (Clubhouse Home, Calendar, Messages and the rest) is served by one server function on Vercel, and no
 * cron runs inside it, so with little traffic it went idle and the next player waited for it to boot: about 5 s on
 * the iPhone app's Home (4 Dec 2026), 7.5 s and 10 s earlier that week. This asks for `/warm` (src/app/warm/page.tsx),
 * a dynamic page that renders nothing, so that function keeps a booted instance. A route handler can't do it itself:
 * route handlers are bundled into other functions.
 *
 * A failed or slow ping is not an error anyone acts on: it returns 200 with what happened, and the next tick tries
 * again.
 *
 * Auth: Vercel Cron sends `Authorization: Bearer ${CRON_SECRET}`.
 */
import { NextResponse, type NextRequest } from 'next/server';
import { requireCronAuth } from '@/lib/cron/auth';
import { recordJobRun } from '@/lib/admin/job-log';
import { pingWarmPage } from '@/lib/cron/warm-pages';

export const runtime = 'nodejs';
export const maxDuration = 30;
export const dynamic = 'force-dynamic';

const JOB = 'warm-pages';

export async function GET(req: NextRequest) {
  const unauthorized = requireCronAuth(req);
  if (unauthorized) return unauthorized;
  return recordJobRun(JOB, async () => NextResponse.json({ success: true, ...(await pingWarmPage(req.nextUrl.origin)) }));
}
