/**
 * Daily demo login restore — GET /api/cron/golf-demo-refresh.
 *
 * The shared demo login is the same for every visitor, so one visitor who
 * changes its password or email (Settings, or the browser console) would lock
 * the demo for everyone. Every run puts both back to the configured values
 * (DEMO_COACH_EMAIL / DEMO_COACH_PASSWORD).
 *
 * The route keeps its old address and job name (golf-demo-refresh) so the
 * jobs board's history carries on. It no longer regenerates the demo team:
 * that daily write sat behind `golf_demo_refresh_v1`, which was never on in
 * production and was removed with the other flags (2026-12-10). The generator
 * itself stays in `src/lib/golf/demo` for the manual scripts
 * (`npm run golf:demo:refresh`, `npm run golf:demo:verify`).
 *
 * Auth: Vercel Cron sends `Authorization: Bearer ${CRON_SECRET}`.
 * Schedule: `35 9 * * *` (vercel.json).
 */
import { NextResponse, type NextRequest } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { recordJobRun } from '@/lib/admin/job-log';
import { requireCronAuth } from '@/lib/cron/auth';
import { logServerError } from '@/lib/server-error-logger';
import { describeError } from '@/lib/utils/describe-error';
import { getDemoCoachCredentials } from '@/lib/demo/config.server';

export const runtime = 'nodejs';
export const maxDuration = 60;
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const unauthorized = requireCronAuth(req);
  if (unauthorized) return unauthorized;

  return recordJobRun('golf-demo-refresh', async () => {
    await restoreDemoLogin();
    return NextResponse.json({ ok: true });
  });
}

async function restoreDemoLogin(): Promise<void> {
  const creds = getDemoCoachCredentials();
  if (!creds) return;
  try {
    const admin = createAdminClient();
    const { data: row, error } = await admin.from('users').select('id').eq('email', creds.email.toLowerCase()).maybeSingle();
    if (error || !row) {
      // Not found means the demo login's email was changed (a visitor confirmed a new address): say so, someone must
      // put it back by hand, because the demo is locked for everyone until then.
      await logServerError(
        error ? `[golf-demo-refresh] demo login lookup failed: ${describeError(error)}` : '[golf-demo-refresh] demo login not found by its configured email; its email may have been changed',
        { action: 'cron.golf-demo-refresh' },
      );
      return;
    }
    const { error: updateError } = await admin.auth.admin.updateUserById(row.id, { email: creds.email, password: creds.password });
    if (updateError) await logServerError(`[golf-demo-refresh] demo login restore failed: ${describeError(updateError)}`, { action: 'cron.golf-demo-refresh' });
  } catch (err) {
    await logServerError(`[golf-demo-refresh] demo login restore threw: ${describeError(err)}`, { action: 'cron.golf-demo-refresh' });
  }
}
