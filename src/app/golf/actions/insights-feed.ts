'use server';

// ============================================================================
// COACHHELM INSIGHT GENERATION - SERVER ACTIONS
// ============================================================================
//
// The coach's insight feed: ranking, the active list and the card actions
// (acknowledge, dismiss, reactivate, resolve, rate). Generation lives in the
// engine (v2 orchestrator running the v3 generators); the v2 team writer that
// lived here was retired 2026-12-10.
//
// Features:
//   - Pattern mining with statistical validation
//   - Causal relationship discovery
//   - Performance predictions with confidence calibration
//   - Shot-level pattern analysis
//   - Composed insights with reasoning chains
//   - Behavior learning from user interactions
//
// ============================================================================
import { notifyInsightResolved } from '@/lib/notifications/insight-notifier';
import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { verifyInsightAccess, insightAccessDenialMessage } from '@/lib/auth/verify-player-access';
import { applyInsightVisibility } from '@/lib/coachhelm/v3/insight-visibility';
import { logServerError } from '@/lib/server-error-logger';
import { fetchAllRowsResult } from '@/lib/supabase/fetch-all-rows';
import {
  rankEvidenceInsights,
  type RankableEvidenceInsight,
} from '@/app/golf/actions/insight-delivery-ranking';
import { recordInsightAction } from '@/lib/coachhelm/v3/effectiveness/event-ledger';
import { withAdminObserved } from '@/lib/admin/observed-action';
import { describeError } from '@/lib/utils/describe-error';
import type { WeightedInsight } from './insights-shared';
import { recordInteraction } from './insights-player-analysis';

export interface TeamPlayerRow {
  id: string;
  first_name: string | null;
  last_name: string | null;
}
/**
 * Gets insights matching coach's top priorities
 * Returns only insights from the top 2 priority categories
 */
/**
 * Gets insights sorted by stroke impact (highest first)
 * For the "Top Insights by Stroke Impact" section
 */
async function getTopInsightsByStrokeImpactImpl(
  weightedInsights: WeightedInsight[],
  limit: number = 5
): Promise<WeightedInsight[]> {
  return [...weightedInsights]
    .sort((a, b) => b.strokeImpactScore - a.strokeImpactScore)
    .slice(0, limit);
}
const observedGetTopInsightsByStrokeImpact = withAdminObserved(
  'getTopInsightsByStrokeImpact',
  { sport: 'golf', feature: 'coachhelm_ai_engine' },
  getTopInsightsByStrokeImpactImpl,
);
export async function getTopInsightsByStrokeImpact(
  weightedInsights: WeightedInsight[],
  limit: number = 5
): Promise<WeightedInsight[]> {
  return observedGetTopInsightsByStrokeImpact(weightedInsights, limit);
}
// ============================================================================
// GET ACTIVE INSIGHTS FOR COACH
// ============================================================================

/** A `golf_coach_insights` row (+ player join) as this feed returns it —
 *  the rankable fields are what `rankEvidenceInsights` reads. */
type ActiveInsightRow = RankableEvidenceInsight & {
  player: { id: string; first_name: string | null; last_name: string | null; avatar_url: string | null } | null;
};
async function getActiveInsightsImpl(limit: number = 10) {
  const supabase = await createClient();

  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { success: false, error: 'Not authenticated', insights: [] };
    }

    const { data: coach } = await supabase
      .from('golf_coaches')
      .select('id')
      .eq('user_id', user.id)
      .single();

    if (!coach) {
      return { success: false, error: 'Coach not found', insights: [] };
    }

    // Apply the SAME shared product-visibility contract (P2 orphan): even
    // though this action currently has no live caller, if it is ever re-wired
    // it must not return stale v2 phantoms or archived/tentative rows. The
    // helper adds the v3-engine + visible-lifecycle + not-dismissed guards on
    // top of the existing coach + status='active' scope.
    //
    // Ranking (repair plan N5): this feed used to `.order('priority')` — a
    // TEXT column, so ascending was high < low < medium < urgent — and cut to
    // `limit` in that non-order. Read the coach's FULL visible active set
    // (≤ 120 rows per coach today; paginated past the PostgREST cap like every
    // other feed), rank it with the SAME `scoreInsight` composite the Hub /
    // player / coach feeds use, then take the top `limit`.
    const { data, error } = await fetchAllRowsResult<ActiveInsightRow>(
      (from, to) =>
        applyInsightVisibility(
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (supabase as any)
            .from('golf_coach_insights')
            .select(
              `
        *,
        player:golf_players(id, first_name, last_name, avatar_url)
      `
            )
            .eq('coach_id', coach.id)
            .eq('status', 'active'),
        )
          .order('id', { ascending: true })
          .range(from, to),
      undefined,
      { table: 'golf_coach_insights', action: 'getActiveInsights', feature: 'coachhelm_ai_engine', sport: 'golf' },
    );

    if (error) {
      await logServerError(`getActiveInsights query failed: ${error.message}`, {
        action: 'getActiveInsights',
        featureArea: 'insights',
        extra: { errorCode: error.code },
      });
      return { success: false, error: 'Failed to generate insights. Please try again.', insights: [] };
    }

    const ranked = await rankEvidenceInsights(data ?? [], {}, [], supabase);
    return { success: true, insights: ranked.slice(0, limit) };
  } catch (error) {
    await logServerError(`getActiveInsights failed: ${describeError(error)}`, {
      action: 'getActiveInsights',
      featureArea: 'insights',
    });
    return { success: false, error: 'An unexpected error occurred', insights: [] };
  }
}
const observedGetActiveInsights = withAdminObserved(
  'getActiveInsights',
  { sport: 'golf', feature: 'coachhelm_ai_engine' },
  getActiveInsightsImpl,
);
export async function getActiveInsights(limit: number = 10) {
  return observedGetActiveInsights(limit);
}
// ============================================================================
// ACKNOWLEDGE INSIGHT
// ============================================================================

async function acknowledgeInsightImpl(insightId: string) {
  const supabase = await createClient();

  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return { success: false, error: 'Not authenticated' };
    }

    // Defensive server-side ownership check on top of RLS. Resolves the
    // insight's team_id and confirms the user staffs that team via
    // golf_team_coach_staff. Multi-org safe (does NOT pick an arbitrary
    // coach row by user_id).
    const access = await verifyInsightAccess(insightId, user.id, supabase);
    if (!access.allowed) {
      return { success: false, error: insightAccessDenialMessage(access.reason) };
    }

    // Write lifecycle_state='addressed' alongside the timestamp so the
    // lifecycle cron can pick it up for the addressed→resolved progression.
    // Without this, acknowledged insights sit in 'detected'/'matured' forever
    // and the cron's healthy-band tracking can never run.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error } = await (supabase as any)
      .from('golf_coach_insights')
      .update({
        status: 'acknowledged',
        acknowledged_at: new Date().toISOString(),
        lifecycle_state: 'addressed',
      })
      .eq('id', insightId)
      .eq('team_id', access.teamId)
      .select('id, player_id');

    if (error) {
      await logServerError(`acknowledgeInsight failed: ${error.message}`, {
        action: 'acknowledgeInsight',
        featureArea: 'insights',
        extra: { insightId, errorCode: error.code },
      });
      return { success: false, error: 'Operation failed. Please try again.' };
    }

    if (!data || data.length === 0) {
      return { success: false, error: 'Insight not found' };
    }

    // P1-12: record the ACK as a real insight action (failure-silent). Only a
    // confirmed update of an authorized row reaches here, so "not-acted can't
    // be acted" holds. player_id comes from the updated row.
    const ackPlayerId = (data[0] as { player_id?: string | null } | undefined)?.player_id;
    if (ackPlayerId) {
      await recordInsightAction({
        insight_id: insightId,
        player_id: ackPlayerId,
        actor_id: user.id,
        actor_role: 'coach',
        action_type: 'acknowledged',
      });
    }

    revalidatePath('/golf/dashboard');
    // C2/F112 — the insights list page is its own route; revalidate it so the
    // acknowledged row updates without a hard reload.
    // Clubhouse addresses: the old Fairway ones only redirect now (GAP-R-14).
    revalidatePath('/golf/dashboard/coachhelm');
    return { success: true };
  } catch (error) {
    await logServerError(`acknowledgeInsight failed: ${describeError(error)}`, {
      action: 'acknowledgeInsight',
      featureArea: 'insights',
      extra: { insightId },
    });
    return { success: false, error: 'An unexpected error occurred' };
  }
}
const observedAcknowledgeInsight = withAdminObserved(
  'acknowledgeInsight',
  { sport: 'golf', feature: 'insights_management' },
  acknowledgeInsightImpl,
);
export async function acknowledgeInsight(insightId: string) {
  return observedAcknowledgeInsight(insightId);
}
// ============================================================================
// DISMISS INSIGHT
// ============================================================================

async function dismissInsightImpl(insightId: string) {
  const supabase = await createClient();

  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return { success: false, error: 'Not authenticated' };
    }

    // Defensive server-side ownership check on top of RLS.
    const access = await verifyInsightAccess(insightId, user.id, supabase);
    if (!access.allowed) {
      return { success: false, error: insightAccessDenialMessage(access.reason) };
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error } = await (supabase as any)
      .from('golf_coach_insights')
      .update({
        status: 'dismissed',
        dismissed: true,
        dismissed_at: new Date().toISOString(),
        lifecycle_state: 'archived',
      })
      .eq('id', insightId)
      .eq('team_id', access.teamId)
      .select('id, player_id');

    if (error) {
      await logServerError(`dismissInsight failed: ${error.message}`, {
        action: 'dismissInsight',
        featureArea: 'insights',
        extra: { insightId, errorCode: error.code },
      });
      return { success: false, error: 'Operation failed. Please try again.' };
    }

    if (!data || data.length === 0) {
      return { success: false, error: 'Insight not found' };
    }

    // P1-12: record the DISMISS as a real insight action (failure-silent).
    const dismissPlayerId = (data[0] as { player_id?: string | null } | undefined)?.player_id;
    if (dismissPlayerId) {
      await recordInsightAction({
        insight_id: insightId,
        player_id: dismissPlayerId,
        actor_id: user.id,
        actor_role: 'coach',
        action_type: 'dismissed',
      });
    }

    revalidatePath('/golf/dashboard');
    // C2/F112 — revalidate the insights list route so the dismissed row drops.
    // Clubhouse addresses: the old Fairway ones only redirect now (GAP-R-14).
    revalidatePath('/golf/dashboard/coachhelm');
    return { success: true };
  } catch (error) {
    await logServerError(`dismissInsight failed: ${describeError(error)}`, {
      action: 'dismissInsight',
      featureArea: 'insights',
      extra: { insightId },
    });
    return { success: false, error: 'An unexpected error occurred' };
  }
}
const observedDismissInsight = withAdminObserved(
  'dismissInsight',
  { sport: 'golf', feature: 'insights_management' },
  dismissInsightImpl,
);
export async function dismissInsight(insightId: string) {
  return observedDismissInsight(insightId);
}
// ============================================================================
// REACTIVATE INSIGHT (undo for acknowledge / dismiss)
// ============================================================================

/**
 * P030 — the truthful reverse of `acknowledgeInsight` / `dismissInsight`, so a
 * per-row triage toast can offer a real Undo (Nielsen #3) that actually
 * restores the row server-side, not just in the UI. Sets the coach axis back to
 * `status='active'`, clears the acknowledge/dismiss stamps, and restores the
 * engine lifecycle axis to the row's prior visible state (passed by the caller
 * from its optimistic snapshot — defaults to 'detected', a visible state, so the
 * row reappears in the canonical V3 feed). Same auth + ownership boundary as the
 * forward actions. Additive — no existing action's contract changes.
 *
 * CH13-14: undoing a DISMISSAL (`undoing: 'dismiss'`) keeps an earlier
 * acknowledgement — dismiss never clears `acknowledged_at`, so the row goes
 * back to 'acknowledged' with its stamp, not to 'active'.
 */
async function reactivateInsightImpl(
  insightId: string,
  priorLifecycleState?: 'detected' | 'matured' | 'addressed' | 'resolved',
  undoing: 'acknowledge' | 'dismiss' = 'acknowledge',
) {
  const supabase = await createClient();

  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return { success: false, error: 'Not authenticated' };
    }

    const access = await verifyInsightAccess(insightId, user.id, supabase);
    if (!access.allowed) {
      return { success: false, error: insightAccessDenialMessage(access.reason) };
    }

    // Restore to a VISIBLE lifecycle state so the row returns to the feed; never
    // leave it 'archived'/'tentative' (the visibility filter would hide it).
    const lifecycle = priorLifecycleState ?? 'detected';

    let restore: { status: 'active' | 'acknowledged'; acknowledged_at?: null } = { status: 'active', acknowledged_at: null };
    if (undoing === 'dismiss') {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: prior, error: priorError } = await (supabase as any)
        .from('golf_coach_insights')
        .select('acknowledged_at')
        .eq('id', insightId)
        .eq('team_id', access.teamId)
        .maybeSingle();
      if (priorError) {
        await logServerError(`reactivateInsight failed: ${priorError.message}`, {
          action: 'reactivateInsight',
          featureArea: 'insights',
          extra: { insightId, errorCode: priorError.code },
        });
        return { success: false, error: 'Operation failed. Please try again.' };
      }
      restore = prior?.acknowledged_at ? { status: 'acknowledged' } : { status: 'active' };
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error } = await (supabase as any)
      .from('golf_coach_insights')
      .update({
        ...restore,
        dismissed: false,
        dismissed_at: null,
        lifecycle_state: lifecycle,
      })
      .eq('id', insightId)
      .eq('team_id', access.teamId)
      .select('id');

    if (error) {
      await logServerError(`reactivateInsight failed: ${error.message}`, {
        action: 'reactivateInsight',
        featureArea: 'insights',
        extra: { insightId, errorCode: error.code },
      });
      return { success: false, error: 'Operation failed. Please try again.' };
    }

    if (!data || data.length === 0) {
      return { success: false, error: 'Insight not found' };
    }

    revalidatePath('/golf/dashboard');
    // Clubhouse addresses: the old Fairway ones only redirect now (GAP-R-14).
    revalidatePath('/golf/dashboard/coachhelm');
    return { success: true };
  } catch (error) {
    await logServerError(`reactivateInsight failed: ${describeError(error)}`, {
      action: 'reactivateInsight',
      featureArea: 'insights',
      extra: { insightId },
    });
    return { success: false, error: 'An unexpected error occurred' };
  }
}
const observedReactivateInsight = withAdminObserved(
  'reactivateInsight',
  { sport: 'golf', feature: 'insights_management' },
  reactivateInsightImpl,
);
export async function reactivateInsight(
  insightId: string,
  priorLifecycleState?: 'detected' | 'matured' | 'addressed' | 'resolved',
  undoing: 'acknowledge' | 'dismiss' = 'acknowledge',
) {
  return observedReactivateInsight(insightId, priorLifecycleState, undoing);
}
// ============================================================================
// RESOLVE INSIGHT
// ============================================================================

async function resolveInsightImpl(insightId: string) {
  const supabase = await createClient();

  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return { success: false, error: 'Not authenticated' };
    }

    // Defensive server-side ownership check on top of RLS.
    const access = await verifyInsightAccess(insightId, user.id, supabase);
    if (!access.allowed) {
      return { success: false, error: insightAccessDenialMessage(access.reason) };
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error } = await (supabase as any)
      .from('golf_coach_insights')
      .update({
        status: 'resolved',
        resolved_at: new Date().toISOString(),
        lifecycle_state: 'resolved',
      })
      .eq('id', insightId)
      .eq('team_id', access.teamId)
      .select('id, player_id, category');

    if (error) {
      await logServerError(`resolveInsight failed: ${error.message}`, {
        action: 'resolveInsight',
        featureArea: 'insights',
        extra: { insightId, errorCode: error.code },
      });
      return { success: false, error: 'Operation failed. Please try again.' };
    }

    if (!data || data.length === 0) {
      return { success: false, error: 'Insight not found' };
    }

    // P1-12: record the RESOLVE as a real insight action (failure-silent).
    const resolvePlayerId = (data[0] as { player_id?: string | null } | undefined)?.player_id;
    if (resolvePlayerId) {
      await recordInsightAction({
        insight_id: insightId,
        player_id: resolvePlayerId,
        actor_id: user.id,
        actor_role: 'coach',
        action_type: 'resolved',
      });
      // Audit row 53: the player hears their insight was closed (never throws).
      await notifyInsightResolved({
        player_id: resolvePlayerId,
        insight_id: insightId,
        category: (data[0] as { category?: string | null }).category ?? 'general',
      });
    }

    revalidatePath('/golf/dashboard');
    // C2/F112 — revalidate the insights list route so the resolved row updates.
    // Clubhouse addresses: the old Fairway ones only redirect now (GAP-R-14).
    revalidatePath('/golf/dashboard/coachhelm');
    return { success: true };
  } catch (error) {
    await logServerError(`resolveInsight failed: ${describeError(error)}`, {
      action: 'resolveInsight',
      featureArea: 'insights',
      extra: { insightId },
    });
    return { success: false, error: 'An unexpected error occurred' };
  }
}
const observedResolveInsight = withAdminObserved(
  'resolveInsight',
  { sport: 'golf', feature: 'insights_management' },
  resolveInsightImpl,
);
export async function resolveInsight(insightId: string) {
  return observedResolveInsight(insightId);
}
// ============================================================================
// RATE INSIGHT (feedback mechanism)
// ============================================================================

/**
 * Allows coaches to rate an insight as helpful or not helpful.
 * Feeds the rating back to the behavior learner to improve future insights.
 */
async function rateInsightImpl(
  insightId: string,
  rating: 'helpful' | 'not_helpful' | 'actionable'
): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient();

  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return { success: false, error: 'Not authenticated' };
    }

    const { data: coach } = await supabase
      .from('golf_coaches')
      .select('id')
      .eq('user_id', user.id)
      .single();

    if (!coach) {
      return { success: false, error: 'Coach not found' };
    }

    // Get the insight to record its type/tone
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: insight, error: insightError } = await (supabase as any)
      .from('golf_coach_insights')
      .select('id, insight_type, priority, metadata')
      .eq('id', insightId)
      .eq('coach_id', coach.id)
      .single();

    // Ownership guard — denying on a failed read is right and is kept. What
    // was wrong is the reason: a discarded error became "Insight not found",
    // telling a coach the insight they are looking at does not exist.
    // .single() reports no-row as PGRST116 rather than null data, so the two
    // are separated explicitly and the genuine not-found still fires.
    if (insightError && (insightError as { code?: string }).code !== 'PGRST116') {
      await logServerError(
        `[insights] insight read failed — denying, but this is an outage not a missing insight: ${describeError(insightError)}`,
        { action: 'insights.rateInsight', featureArea: 'coachhelm' },
      );
      return { success: false, error: "Couldn't load this insight. Please try again." };
    }

    if (!insight) {
      return { success: false, error: 'Insight not found' };
    }

    // Update the insight metadata with the rating
    const existingMetadata = (insight.metadata as Record<string, unknown>) || {};
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error: updateError } = await (supabase as any)
      .from('golf_coach_insights')
      .update({
        metadata: {
          ...existingMetadata,
          coach_rating: rating,
          rated_at: new Date().toISOString(),
        },
      })
      .eq('id', insightId);

    if (updateError) {
      return { success: false, error: 'Failed to save rating' };
    }

    // Record interaction for the behavior learner
    try {
      await recordInteraction(coach.id, 'coach', 'feedback', `insight_${rating}`, {
        insightId,
        // snake_case: BehaviorLearner.aggregate() buckets byInsightType off
        // metadata.insight_type (not the camelCase insightType below, kept
        // for existing readers of this metadata blob).
        insight_type: insight.insight_type,
        insightType: insight.insight_type,
        priority: insight.priority,
        rating,
      });
    } catch (err) {
      // Non-critical - don't fail the operation
      await logServerError(`rateInsight interaction recording failed: ${describeError(err)}`, {
        action: 'rateInsight.recordInteraction',
        featureArea: 'insights',
        extra: { insightId },
      }, 'warning');
    }

    return { success: true };
  } catch (error) {
    await logServerError(`rateInsight failed: ${describeError(error)}`, {
      action: 'rateInsight',
      featureArea: 'insights',
      extra: { insightId },
    });
    return { success: false, error: 'An unexpected error occurred' };
  }
}
const observedRateInsight = withAdminObserved(
  'rateInsight',
  { sport: 'golf', feature: 'insights_management' },
  rateInsightImpl,
);
export async function rateInsight(
  insightId: string,
  rating: 'helpful' | 'not_helpful' | 'actionable'
): Promise<{ success: boolean; error?: string }> {
  return observedRateInsight(insightId, rating);
}
