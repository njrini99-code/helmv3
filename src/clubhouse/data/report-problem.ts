'use server';

import { createClient } from '@/lib/supabase/server';
import { checkRateLimit } from '@/lib/auth/rate-limit';
import { pickGolfDashboardRole } from '@/lib/auth/golf-dashboard-role';
import { sendOpsAlert } from '@/lib/admin/digest/transport';
import { withAdminObserved } from '@/lib/admin/observed-action';
import { logServerError } from '@/lib/server-error-logger';
import { suggestionPlace, suggestionText } from '../lib/suggestion';
import {
  buildProblemReportEmail,
  REPORT_EMAIL_RATE,
  REPORT_MAX,
  reportMessage,
  reportSteps,
  type ProblemReportEmailResult,
  type ProblemReportInput,
} from '../lib/report-problem-email';

/**
 * Report a problem's email (CH-1912): each report also goes to the owners' inbox, beside the Sentry user feedback the
 * sheet sends (lib/report-problem.ts), so a report reaches them even when Sentry is out of quota or down. The sheet runs
 * the two sends side by side and counts the report as sent when either lands; neither waits on, or stops, the other.
 *
 * The mail goes through the owner-only ops transport, the one Send a suggestion and the demo-request alert use
 * (`OPS_DIGEST_RESEND_API_KEY` to `OPS_DIGEST_TO`, src/lib/admin/digest/transport.ts). It is mail TO the owners, so the
 * customer-email kill switch does not apply (memory/features/email_outbound.md, "Stays ON").
 *
 * Unlike a suggestion, a report carries no name, no email and no Reply-To: the sheet promises "Never your name or email"
 * and players may be minors. The role and the opaque user id are read here, from the session; the browser sends only the
 * words, where it was and its last steps, each checked and masked again here. The logs name a reason and the role only.
 */

const PLACE = 'clubhouse.report-problem';

async function log(reason: string, role: string | null): Promise<void> {
  try {
    await logServerError(`[${PLACE}] problem report email not sent: ${reason}`, {
      action: PLACE,
      featureArea: 'feedback',
      source: 'server_action',
      title: `Problem report email not sent (${role ?? 'unknown role'})`,
    });
  } catch {
    // Logging never decides the answer.
  }
}

function releaseLabel(): string | null {
  const r = process.env.NEXT_PUBLIC_SENTRY_RELEASE ?? '';
  return /^[\w.-]{1,64}$/.test(r) ? r : null;
}

function envLabel(): string | null {
  const vercelEnv = process.env.VERCEL_ENV ?? null;
  if (vercelEnv === 'production') return null;
  return vercelEnv ?? process.env.NODE_ENV ?? 'development';
}

async function emailProblemReportImpl(input: ProblemReportInput): Promise<ProblemReportEmailResult> {
  let role: 'coach' | 'player' | null = null;
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { ok: false, reason: 'signed-out' };

    const raw = suggestionText(input?.text);
    if (!raw) return { ok: false, reason: 'empty' };
    if (raw.length > REPORT_MAX) return { ok: false, reason: 'too-long' };

    const [coachRes, playerRes] = await Promise.all([
      supabase.from('golf_coaches').select('id, onboarding_completed').eq('user_id', user.id).maybeSingle(),
      supabase.from('golf_players').select('id, onboarding_completed').eq('user_id', user.id).maybeSingle(),
    ]);
    if (!coachRes.error && !playerRes.error) {
      role = pickGolfDashboardRole({
        coach: coachRes.data as { id: string; onboarding_completed: boolean | null } | null,
        player: playerRes.data as { id: string; onboarding_completed: boolean | null } | null,
      });
      // Clubhouse only: an account with no golf coach or player profile has no sheet to send from.
      if (!role) return { ok: false, reason: 'signed-out' };
    }
    // A profile read that failed only loses the role label: the report still goes, as "Unknown role".

    const limit = await checkRateLimit(`clubhouse-report:${user.id}`, REPORT_EMAIL_RATE);
    if (!limit.allowed) return { ok: false, reason: 'rate-limited' };

    const place = suggestionPlace(input ?? {});
    const mail = buildProblemReportEmail({
      text: reportMessage(raw),
      role,
      userId: user.id,
      page: place.page,
      route: place.route,
      platform: place.platform,
      steps: reportSteps(input?.steps),
      release: releaseLabel(),
      at: new Date(),
      envLabel: envLabel(),
    });
    const sent = await sendOpsAlert(mail);
    if (!sent.sent) {
      // A reason code only: the transport's own codes, or a generic one for Resend's message (which can quote an address).
      const reason = sent.skipped ? (sent.reason ?? 'skipped') : 'resend-refused';
      await log(reason, role);
      return { ok: false, reason: 'unavailable' };
    }
    return { ok: true };
  } catch (err) {
    await log(`threw ${err instanceof Error ? err.name : 'unknown'}`, role);
    return { ok: false, reason: 'unavailable' };
  }
}

const observedEmailProblemReport = withAdminObserved(
  'clubhouse.emailProblemReport',
  { sport: 'golf', featureArea: 'feedback', observeSoftFailures: false },
  emailProblemReportImpl,
);

/** Emails the owners one problem report. Never throws: every failure is `{ ok: false, reason }`. */
export async function emailProblemReport(input: ProblemReportInput): Promise<ProblemReportEmailResult> {
  return observedEmailProblemReport(input);
}
