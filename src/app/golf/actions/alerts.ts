'use server';

// ============================================================================
// COACH ALERT BADGE - SERVER ACTION
// ============================================================================
// getAlertCounts feeds the coach's alert badge. The old Scan Team action
// (generateAlerts) and its private getCoachAlerts reader had no caller and
// were removed with the v2 → core move (2026-12-10).

import { createClient } from '@/lib/supabase/server';
import { logServerError } from '@/lib/server-error-logger';
import { applyInsightVisibility } from '@/lib/coachhelm/v3/insight-visibility';
import { withAdminObserved } from '@/lib/admin/observed-action';
import { describeError } from '@/lib/utils/describe-error';

// ============================================================================
// GET ALERT COUNTS
// ============================================================================

const EMPTY_ALERT_COUNTS = { critical: 0, warning: 0, info: 0, total: 0 };

async function getAlertCountsImpl(
  coachId: string
): Promise<{
  success: boolean;
  counts?: { critical: number; warning: number; info: number; total: number };
  error?: string;
  /**
   * True when the caller has no live session/authorization for this coach
   * record. The 45s badge poll in notification-badge-context.tsx keeps this
   * action warm for the lifetime of an open tab, so it routinely outlives a
   * logout or a session/idle-timeout expiry — that's an expected client
   * state, not an incident. Return a silent, honest empty result (no
   * `error`, no thrown/logged failure) instead of `{success:false}`, which
   * `observeActionSoftFailure` would otherwise persist to the Bridge on
   * every single poll. The flag lets the client stop polling once it learns
   * the session is gone, rather than repeating the same expected miss
   * forever.
   */
  authExpired?: boolean;
}> {
  const supabase = await createClient();

  // Auth check: verify user owns this coach record
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return { success: true, counts: EMPTY_ALERT_COUNTS, authExpired: true };
  }

  const { data: coach, error: countsCoachError } = await supabase
    .from('golf_coaches')
    .select('id')
    .eq('id', coachId)
    .eq('user_id', user.id)
    .maybeSingle();

  // This one returns EMPTY COUNTS with authExpired — so the alert badge reads
  // zero and the coach is told their session lapsed. A failed read produced
  // exactly that: a clean "nothing needs your attention" on a surface whose
  // whole job is to say when something does.
  //
  // `.maybeSingle()`, not `.single()`: this badge is POLLED, so `.single()`'s PGRST116 on an expired
  // session reported an exception to Sentry on every poll of every lapsed
  // tab (JAVASCRIPT-NEXTJS-QZ, culprit POST /golf/dashboard/calendar) for a
  // state this function answers deliberately three lines down.
  if (countsCoachError) {
    await logServerError(
      `alerts: coach identity read failed while counting for ${coachId}; badge will read zero: ${describeError(countsCoachError)}`,
      { action: 'alerts.getAlertCounts', featureArea: 'coachhelm' },
      'warning',
    );
  }

  if (!coach) {
    return { success: true, counts: EMPTY_ALERT_COUNTS, authExpired: true };
  }

  try {
    // Apply the SAME product-visibility contract every coach surface uses
    // (P1/P2): the badge must NOT count stale v2 rows or rows the engine
    // archived (v3 stale-scope retraction leaves status='active' but flips
    // lifecycle_state='archived', so a lifecycle filter is load-bearing —
    // `.eq('status','active')` alone lets all 64 archived-active rows through).
    const { data, error } = await applyInsightVisibility(
      supabase
        .from('golf_coach_insights')
        .select('priority')
        .eq('coach_id', coachId)
        .eq('dismissed', false)
        .eq('status', 'active'),
    );

    if (error) {
      return { success: false, error: 'Failed to fetch alert counts' };
    }

    const counts = {
      critical: 0,
      warning: 0,
      info: 0,
      total: data?.length || 0,
    };

    (data || []).forEach((insight) => {
      // The live priority enum is low | medium | high | urgent. `urgent` is the
      // top severity and MUST land in the critical bucket — the old check
      // (`'critical' || 'high'`) tested a 'critical' value that the enum never
      // emits and silently dropped every 'urgent' row into INFO, undercounting
      // the badge's critical tier.
      if (insight.priority === 'urgent' || insight.priority === 'high') {
        counts.critical++;
      } else if (insight.priority === 'medium') {
        counts.warning++;
      } else {
        counts.info++;
      }
    });

    return { success: true, counts };
  } catch (error) {
    await logServerError(`getAlertCounts failed: ${describeError(error)}`, {
      action: 'getAlertCounts',
      featureArea: 'alerts',
      extra: { coachId },
    });
    return { success: false, error: 'An unexpected error occurred' };
  }
}

const observedGetAlertCounts = withAdminObserved(
  'getAlertCounts',
  { sport: 'golf', feature: 'alerts_system' },
  getAlertCountsImpl,
);
export async function getAlertCounts(
  coachId: string
): Promise<{
  success: boolean;
  counts?: { critical: number; warning: number; info: number; total: number };
  error?: string;
  authExpired?: boolean;
}> {
  return observedGetAlertCounts(coachId);
}
