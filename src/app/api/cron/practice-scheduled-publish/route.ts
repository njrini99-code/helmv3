/**
 * Practice scheduled publish (RULES F6), every minute.
 *
 * Publishes each plan whose coach picked "Publish at" and whose time has come, through the same publish as the coach's own button
 * (src/lib/golf/practice-publish-core.ts), as the coach who set the time. A plan that can't go is not published, its schedule is
 * cleared, and that coach is told why. The logic is in src/lib/golf/practice-scheduled-publish.ts.
 *
 * Quiet by design: while 20261201100000 is not applied (the column or the functions answer 42703 / PGRST202), a tick does nothing and
 * returns 200, so production never reads as a failing cron before the migration.
 *
 * Auth: Vercel Cron sends `Authorization: Bearer ${CRON_SECRET}`.
 */
import { NextResponse, type NextRequest } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireCronAuth } from '@/lib/cron/auth';
import { recordJobRun } from '@/lib/admin/job-log';
import { logServerError } from '@/lib/server-error-logger';
import { describeError } from '@/lib/utils/describe-error';
import { runScheduledPublishes } from '@/lib/golf/practice-scheduled-publish';

export const runtime = 'nodejs';
export const maxDuration = 60;
export const dynamic = 'force-dynamic';

const JOB = 'practice-scheduled-publish';

async function handle() {
  try {
    const run = await runScheduledPublishes(createAdminClient());
    if (run.unavailable) return NextResponse.json({ success: true, skipped: 'not_applied' });
    return NextResponse.json({ success: true, ...run });
  } catch (error) {
    await logServerError(`cron.practiceScheduledPublish failed: ${describeError(error)}`, { action: 'cron.practiceScheduledPublish', featureArea: 'practice_plans', errorCode: 'CH-17206' }, 'error');
    return NextResponse.json({ success: false, error: describeError(error) }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  const unauthorized = requireCronAuth(req);
  if (unauthorized) return unauthorized;
  return recordJobRun(JOB, handle);
}
