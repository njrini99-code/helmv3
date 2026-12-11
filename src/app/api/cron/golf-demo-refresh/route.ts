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
 * It first signs in with the configured values. When that works nothing was changed and nothing is written: a restore
 * that rewrites the same password still runs Supabase's password rule, and a configured password older than the rule
 * (lower, upper, digit and symbol) failed every night (2026-12-10 and 2026-12-11) although the login was intact. Only a
 * login that no longer signs in is rewritten, and a configured password the rule refuses is then reported by name, with
 * the email still restored on its own.
 *
 * Auth: Vercel Cron sends `Authorization: Bearer ${CRON_SECRET}`.
 * Schedule: `35 9 * * *` (vercel.json).
 */
import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { createAdminClient } from '@/lib/supabase/admin';
import { recordJobRun } from '@/lib/admin/job-log';
import { requireCronAuth } from '@/lib/cron/auth';
import { logServerError } from '@/lib/server-error-logger';
import { describeError } from '@/lib/utils/describe-error';
import { getDemoCoachCredentials } from '@/lib/demo/config.server';
import { tryGetPublishableKey } from '@/lib/supabase/keys.mjs';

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
    if (await signsIn(creds)) return;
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
    if (!updateError) return;
    if (isWeakPassword(updateError)) {
      // The configured password itself is refused, so no run can restore it: put the email back on its own and name the
      // setting to change.
      await admin.auth.admin.updateUserById(row.id, { email: creds.email });
      await logServerError(
        '[golf-demo-refresh] the demo login no longer signs in, and DEMO_COACH_PASSWORD fails the Supabase password rule (it needs a lowercase letter, an uppercase letter, a digit and a symbol), so it cannot be restored. Set a password that meets the rule in DEMO_COACH_PASSWORD.',
        { action: 'cron.golf-demo-refresh' },
      );
      return;
    }
    await logServerError(`[golf-demo-refresh] demo login restore failed: ${describeError(updateError)}`, { action: 'cron.golf-demo-refresh' });
  } catch (err) {
    await logServerError(`[golf-demo-refresh] demo login restore threw: ${describeError(err)}`, { action: 'cron.golf-demo-refresh' });
  }
}

/**
 * True when the configured email and password still sign in, which means neither was changed. The session it opens is
 * this one request's: nothing stores it, and it is signed out at once (scope local, so visitors in the demo keep theirs).
 * False on any failure, which sends the run on to the restore.
 */
async function signsIn(creds: { email: string; password: string }): Promise<boolean> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const { key } = tryGetPublishableKey();
  if (!url || !key) return false;
  try {
    const client = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } });
    const { data, error } = await client.auth.signInWithPassword(creds);
    if (error || !data.session) return false;
    await client.auth.signOut({ scope: 'local' }).catch(() => undefined);
    return true;
  } catch {
    return false;
  }
}

/** Supabase Auth's refusal of a password that fails the project's password rule. */
function isWeakPassword(error: { code?: string; message?: string }): boolean {
  return error.code === 'weak_password' || /password should (contain|be)/i.test(error.message ?? '');
}
