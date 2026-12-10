'use server';

// ============================================================================
// COACHHELM ANALYTICS - SERVER ACTIONS
// ============================================================================
//
// Provides data fetching for the CoachHelm Analytics Dashboard.
// Tracks insight effectiveness, prediction accuracy, and pattern impact.
//
// ============================================================================

import { applyInsightVisibility } from '@/lib/coachhelm/v3/insight-visibility';
import { createClient } from '@/lib/supabase/server';
import { fetchAllRowsResult } from '@/lib/supabase/fetch-all-rows';
import { getInsightEffectivenessSignals, type TrustSignal } from '@/lib/coachhelm/v3/effectiveness/event-ledger';
import { logServerError } from '@/lib/server-error-logger';
import { verifyTeamAccess } from '@/lib/auth/verify-player-access';
import { withAdminObserved } from '@/lib/admin/observed-action';
import { describeError } from '@/lib/utils/describe-error';
import {
  isGradedPrediction,
  landedInInterval,
} from '@/lib/coachhelm/core/analytics/prediction-performance-writer';
import { RETIRED_PREDICTION_CATEGORIES } from '@/lib/coachhelm/core/learning/outcome-validator';
import { getUserResilient } from '@/lib/auth/resilient-get-user';

// ============================================================================
// TYPES
// ============================================================================

export interface DateRange {
  start: Date;
  end: Date;
}

export interface InsightTypeMetrics {
  insightType: string;
  insightsGenerated: number;
  insightsDismissed: number;
  insightsActedUpon: number;
  insightsWithOutcome: number;
  outcomesImproved: number;
  outcomesNoChange: number;
  outcomesWorsened: number;
  actionRate: number;
  improvementRate: number;
  effectivenessScore: number;
}

export interface InsightEffectivenessData {
  byType: InsightTypeMetrics[];
  overall: {
    totalGenerated: number;
    totalActedUpon: number;
    totalWithOutcome: number;
    totalImproved: number;
    overallActionRate: number;
    overallImprovementRate: number;
    overallEffectivenessScore: number;
  };
  periodStart: string;
  periodEnd: string;
}

export interface PredictionAccuracyPoint {
  date: string;
  accuracyRate: number;
  predictionsMade: number;
  predictionsValidated: number;
}

export interface ConfidenceBucket {
  range: string;
  minConfidence: number;
  maxConfidence: number;
  predictionsCount: number;
  actualAccuracy: number;
  expectedAccuracy: number;
  calibrationError: number;
}

export interface ErrorDistribution {
  category: string;
  count: number;
  percentage: number;
}

export interface PredictionPerformanceData {
  accuracyOverTime: PredictionAccuracyPoint[];
  calibration: ConfidenceBucket[];
  errorDistribution: ErrorDistribution[];
  summary: {
    totalPredictions: number;
    validatedPredictions: number;
    overallAccuracy: number;
    meanAbsoluteError: number;
    calibrationScore: number;
    overconfidenceRate: number;
    underconfidenceRate: number;
  };
  periodStart: string;
  periodEnd: string;
}

export interface PatternLifecycle {
  detected: number;
  confirmed: number;
  addressed: number;
  resolved: number;
  dismissed: number;
}

export interface ImpactfulPattern {
  id: string;
  description: string;
  playerName: string;
  strokesImpact: number;
  lifecycleState: string;
  confidence: number;
  detectedAt: string;
  resolvedAt: string | null;
}

export interface PatternImpactData {
  lifecycle: PatternLifecycle;
  totalStrokesSaved: number;
  patternsDetected: number;
  patternsAddressed: number;
  patternsResolved: number;
  conversionRate: number;
  topPatterns: ImpactfulPattern[];
  periodStart: string;
  periodEnd: string;
}

export interface CoachHelmOverviewData {
  totalInsights: number;
  actionRate: number;
  improvementRate: number;
  predictionAccuracy: number;
  strokesSavedEstimate: number;
  activePatternsCount: number;
  insightsThisWeek: number;
  insightsChange: number;
  lastUpdated: string;
}

// ============================================================================
// GET INSIGHT EFFECTIVENESS
// ============================================================================

async function getInsightEffectivenessImpl(
  teamId: string,
  dateRange?: DateRange
): Promise<{ success: boolean; data?: InsightEffectivenessData; error?: string }> {
  const supabase = await createClient();
  // Resilient, not raw: a sub-second GoTrue blip must not tell a signed-in
  // coach they are not authenticated. getUserResilient retries a transient
  // auth error once before falling back to a local cookie read — see the
  // 2026-07-29 incident its docblock records, where 292 AuthRetryableFetchErrors
  // took the site down because raw getUser() was trusted at face value.
  const { user } = await getUserResilient(supabase);
  if (!user) {
    return { success: false, error: 'Unauthorized' };
  }

  const access = await verifyTeamAccess(teamId, user.id, supabase);
  if (!access.allowed) {
    return { success: false, error: 'Forbidden' };
  }

  try {
    // Default to last 30 days if no range provided
    const end = dateRange?.end || new Date();
    const start = dateRange?.start || new Date(end.getTime() - 30 * 24 * 60 * 60 * 1000);

    // Query insight effectiveness table
    const { data: effectiveness, error } = await supabase
      .from('golf_insight_effectiveness')
      .select('*')
      .eq('team_id', teamId)
      .gte('period_start', start.toISOString().split('T')[0])
      .lte('period_end', end.toISOString().split('T')[0])
      .order('insight_type');

    if (error) {
      // Surface the error instead of silently masking it with empty mock
      // data. The UI already knows how to render an error state; the old
      // behavior made broken queries look like "no activity yet".
      await logServerError(`getInsightEffectiveness query failed: ${error.message}`, {
        action: 'getInsightEffectiveness',
        featureArea: 'coachhelm_analytics',
        extra: { teamId, errorCode: error.code },
      });
      return { success: false, error: error.message };
    }

    if (!effectiveness || effectiveness.length === 0) {
      // No aggregated rows yet — fall back to computing live from the
      // insights table. This branch is a genuine "no data yet", not an
      // error signal.
      return await calculateInsightEffectivenessFromInsights(teamId, start, end);
    }

    // Aggregate by type
    const byTypeMap = new Map<string, InsightTypeMetrics>();

    for (const row of effectiveness) {
      const existing = byTypeMap.get(row.insight_type);
      if (existing) {
        existing.insightsGenerated += row.insights_generated || 0;
        existing.insightsDismissed += row.insights_dismissed || 0;
        existing.insightsActedUpon += row.insights_acted_upon || 0;
        existing.insightsWithOutcome += row.insights_with_outcome || 0;
        existing.outcomesImproved += row.outcomes_improved || 0;
        existing.outcomesNoChange += row.outcomes_no_change || 0;
        existing.outcomesWorsened += row.outcomes_worsened || 0;
      } else {
        byTypeMap.set(row.insight_type, {
          insightType: formatInsightType(row.insight_type),
          insightsGenerated: row.insights_generated || 0,
          insightsDismissed: row.insights_dismissed || 0,
          insightsActedUpon: row.insights_acted_upon || 0,
          insightsWithOutcome: row.insights_with_outcome || 0,
          outcomesImproved: row.outcomes_improved || 0,
          outcomesNoChange: row.outcomes_no_change || 0,
          outcomesWorsened: row.outcomes_worsened || 0,
          actionRate: row.action_rate || 0,
          improvementRate: row.improvement_rate || 0,
          effectivenessScore: row.effectiveness_score || 0,
        });
      }
    }

    // Recalculate rates after aggregation
    const byType = Array.from(byTypeMap.values()).map((metrics) => ({
      ...metrics,
      actionRate: metrics.insightsGenerated > 0
        ? metrics.insightsActedUpon / metrics.insightsGenerated
        : 0,
      improvementRate: metrics.insightsWithOutcome > 0
        ? metrics.outcomesImproved / metrics.insightsWithOutcome
        : 0,
      effectivenessScore: calculateEffectivenessScore(
        metrics.insightsActedUpon,
        metrics.insightsGenerated,
        metrics.outcomesImproved,
        metrics.insightsWithOutcome
      ),
    }));

    // Calculate overall totals
    const totals = byType.reduce(
      (acc, m) => ({
        totalGenerated: acc.totalGenerated + m.insightsGenerated,
        totalActedUpon: acc.totalActedUpon + m.insightsActedUpon,
        totalWithOutcome: acc.totalWithOutcome + m.insightsWithOutcome,
        totalImproved: acc.totalImproved + m.outcomesImproved,
      }),
      { totalGenerated: 0, totalActedUpon: 0, totalWithOutcome: 0, totalImproved: 0 }
    );

    return {
      success: true,
      data: {
        byType: byType.sort((a, b) => b.effectivenessScore - a.effectivenessScore),
        overall: {
          ...totals,
          overallActionRate: totals.totalGenerated > 0
            ? totals.totalActedUpon / totals.totalGenerated
            : 0,
          overallImprovementRate: totals.totalWithOutcome > 0
            ? totals.totalImproved / totals.totalWithOutcome
            : 0,
          overallEffectivenessScore: calculateEffectivenessScore(
            totals.totalActedUpon,
            totals.totalGenerated,
            totals.totalImproved,
            totals.totalWithOutcome
          ),
        },
        periodStart: start.toISOString(),
        periodEnd: end.toISOString(),
      },
    };
  } catch (error) {
    await logServerError(`getInsightEffectiveness failed: ${describeError(error)}`, {
      action: 'getInsightEffectiveness',
      featureArea: 'coachhelm_analytics',
      extra: { teamId },
    });
    return { success: false, error: 'Failed to fetch insight effectiveness data' };
  }
}

const observedGetInsightEffectiveness = withAdminObserved(
  'getInsightEffectiveness',
  { sport: 'golf', feature: 'coachhelm_analytics' },
  getInsightEffectivenessImpl,
);

export async function getInsightEffectiveness(
  teamId: string,
  dateRange?: DateRange
): Promise<{ success: boolean; data?: InsightEffectivenessData; error?: string }> {
  return observedGetInsightEffectiveness(teamId, dateRange);
}

// ============================================================================
// GET PREDICTION PERFORMANCE
// ============================================================================

async function getPredictionPerformanceImpl(
  teamId: string,
  dateRange?: DateRange
): Promise<{ success: boolean; data?: PredictionPerformanceData; error?: string }> {
  const supabase = await createClient();
  // Resilient, not raw: a sub-second GoTrue blip must not tell a signed-in
  // coach they are not authenticated. getUserResilient retries a transient
  // auth error once before falling back to a local cookie read — see the
  // 2026-07-29 incident its docblock records, where 292 AuthRetryableFetchErrors
  // took the site down because raw getUser() was trusted at face value.
  const { user } = await getUserResilient(supabase);
  if (!user) {
    return { success: false, error: 'Unauthorized' };
  }

  const access = await verifyTeamAccess(teamId, user.id, supabase);
  if (!access.allowed) {
    return { success: false, error: 'Forbidden' };
  }

  try {
    const end = dateRange?.end || new Date();
    const start = dateRange?.start || new Date(end.getTime() - 30 * 24 * 60 * 60 * 1000);

    // Query prediction model performance.
    //
    // The writer (prediction-performance-writer.ts) snapshots a rolling
    // 30-day window: period_start = period_end - 30d. If we filter on
    // `period_start >= now - 30d` AND the reader's 30-day window matches
    // the writer's, even a one-day temporal drift between cron run-time
    // and reader request-time filters every row out — this caused
    // "Predictions: 0" with valid rows in the table. Filter on `period_end`
    // instead: "rollups whose window ended within the last 30 days".
    const { data: performance, error } = await supabase
      .from('golf_prediction_model_performance')
      .select('*')
      .eq('team_id', teamId)
      .gte('period_end', start.toISOString().split('T')[0])
      .order('period_end', { ascending: true });

    if (error) {
      await logServerError(`getPredictionPerformance query failed: ${error.message}`, {
        action: 'getPredictionPerformance',
        featureArea: 'coachhelm_analytics',
        extra: { teamId, errorCode: error.code },
      });
      return { success: false, error: error.message };
    }

    if (!performance || performance.length === 0) {
      // Genuine empty — fall through to raw-predictions calculation.
      return await calculatePredictionPerformanceFromPredictions(teamId, start, end);
    }

    // Build accuracy over time from performance records. Each row is a
    // 30-day rolling-window snapshot keyed by `period_end` (the as-of date),
    // so plot against period_end for a meaningful time-series trend.
    const accuracyOverTime: PredictionAccuracyPoint[] = performance.map((p: Record<string, unknown>) => ({
      date: (p.period_end as string) || (p.period_start as string),
      accuracyRate: (p.accuracy_rate as number) || 0,
      predictionsMade: (p.predictions_made as number) || 0,
      predictionsValidated: (p.predictions_validated as number) || 0,
    }));

    // Each performance row is a rolling 30-day snapshot keyed by period_end.
    // Adjacent rows share ~29 days of predictions, so summing predictions_made
    // / predictions_validated across all rows would multi-count the same
    // underlying events. Use only the latest snapshot for "total" counts and
    // average rate-style metrics across the time series.
    const latest = performance[performance.length - 1] as Record<string, unknown>;

    // Aggregate calibration data — average the per-snapshot accuracy at each
    // confidence range so the buckets shipped to the UI actually reflect the
    // calibrationMap rather than the previous hard-coded zeros.
    const calibrationMap = new Map<string, { total: number; accurate: number }>();
    for (const p of performance) {
      const byConfidence = (p.accuracy_by_confidence as Record<string, number>) || {};
      for (const [range, accuracy] of Object.entries(byConfidence)) {
        const existing = calibrationMap.get(range) || { total: 0, accurate: 0 };
        existing.total += 1;
        existing.accurate += accuracy;
        calibrationMap.set(range, existing);
      }
    }

    const calibrationBuckets: ConfidenceBucket[] = [
      { range: '0-20%', minConfidence: 0, maxConfidence: 0.2, predictionsCount: 0, actualAccuracy: 0, expectedAccuracy: 0.1, calibrationError: 0 },
      { range: '20-40%', minConfidence: 0.2, maxConfidence: 0.4, predictionsCount: 0, actualAccuracy: 0, expectedAccuracy: 0.3, calibrationError: 0 },
      { range: '40-60%', minConfidence: 0.4, maxConfidence: 0.6, predictionsCount: 0, actualAccuracy: 0, expectedAccuracy: 0.5, calibrationError: 0 },
      { range: '60-80%', minConfidence: 0.6, maxConfidence: 0.8, predictionsCount: 0, actualAccuracy: 0, expectedAccuracy: 0.7, calibrationError: 0 },
      { range: '80-100%', minConfidence: 0.8, maxConfidence: 1.0, predictionsCount: 0, actualAccuracy: 0, expectedAccuracy: 0.9, calibrationError: 0 },
    ];

    const calibration: ConfidenceBucket[] = calibrationBuckets.map((bucket) => {
      const agg = calibrationMap.get(bucket.range);
      if (!agg || agg.total === 0) return bucket;
      const actualAccuracy = agg.accurate / agg.total;
      return {
        ...bucket,
        predictionsCount: agg.total,
        actualAccuracy,
        calibrationError: Math.abs(actualAccuracy - bucket.expectedAccuracy),
      };
    });

    // Aggregate error distribution
    const errorCounts: Record<string, number> = {};
    let totalErrors = 0;
    // Latest snapshot only: error_distribution holds COUNTS over a rolling
    // 30-day window, and adjacent snapshots share ~29 days, so summing them
    // multi-counted every prediction (31,347 "made" for 1,148 real ones).
    for (const p of [latest]) {
      const dist = (p.error_distribution as Record<string, number>) || {};
      for (const [cat, count] of Object.entries(dist)) {
        errorCounts[cat] = (errorCounts[cat] || 0) + count;
        totalErrors += count;
      }
    }

    const errorDistribution: ErrorDistribution[] = Object.entries(errorCounts).map(([cat, count]) => ({
      category: formatErrorCategory(cat),
      count,
      percentage: totalErrors > 0 ? (count / totalErrors) * 100 : 0,
    }));

    // Average rate-style metrics across snapshots for the secondary
    // (informational) error rates; pull totals from the latest snapshot so we
    // don't double-count overlapping rolling windows.
    const rateTotals = performance.reduce(
      (acc: { mae: number; overconf: number; underconf: number }, p: Record<string, unknown>) => ({
        mae: acc.mae + ((p.mean_absolute_error as number) || 0),
        overconf: acc.overconf + ((p.overconfidence_rate as number) || 0),
        underconf: acc.underconf + ((p.underconfidence_rate as number) || 0),
      }),
      { mae: 0, overconf: 0, underconf: 0 }
    );

    const count = performance.length || 1;

    return {
      success: true,
      data: {
        accuracyOverTime,
        calibration,
        errorDistribution,
        summary: {
          totalPredictions: (latest?.predictions_made as number) || 0,
          validatedPredictions: (latest?.predictions_validated as number) || 0,
          // overallAccuracy must share the SAME window as validatedPredictions
          // so the hero sentence "X% of N resolved proved accurate" is
          // arithmetically true. Both now describe the latest rolling snapshot
          // rather than pairing an all-snapshot average rate with a
          // single-snapshot count (two different denominators).
          overallAccuracy: (latest?.accuracy_rate as number) || 0,
          meanAbsoluteError: rateTotals.mae / count,
          calibrationScore: (latest?.calibration_score as number) || 0,
          overconfidenceRate: rateTotals.overconf / count,
          underconfidenceRate: rateTotals.underconf / count,
        },
        periodStart: start.toISOString(),
        periodEnd: end.toISOString(),
      },
    };
  } catch (error) {
    await logServerError(`getPredictionPerformance failed: ${describeError(error)}`, {
      action: 'getPredictionPerformance',
      featureArea: 'coachhelm_analytics',
      extra: { teamId },
    });
    return { success: false, error: 'Failed to fetch prediction performance data' };
  }
}

const observedGetPredictionPerformance = withAdminObserved(
  'getPredictionPerformance',
  { sport: 'golf', feature: 'coachhelm_analytics' },
  getPredictionPerformanceImpl,
);

export async function getPredictionPerformance(
  teamId: string,
  dateRange?: DateRange
): Promise<{ success: boolean; data?: PredictionPerformanceData; error?: string }> {
  return observedGetPredictionPerformance(teamId, dateRange);
}

// ============================================================================
// GET PATTERN IMPACT
// ============================================================================

async function getPatternImpactImpl(
  teamId: string,
  dateRange?: DateRange
): Promise<{ success: boolean; data?: PatternImpactData; error?: string }> {
  const supabase = await createClient();
  // Resilient, not raw: a sub-second GoTrue blip must not tell a signed-in
  // coach they are not authenticated. getUserResilient retries a transient
  // auth error once before falling back to a local cookie read — see the
  // 2026-07-29 incident its docblock records, where 292 AuthRetryableFetchErrors
  // took the site down because raw getUser() was trusted at face value.
  const { user } = await getUserResilient(supabase);
  if (!user) {
    return { success: false, error: 'Unauthorized' };
  }

  const access = await verifyTeamAccess(teamId, user.id, supabase);
  if (!access.allowed) {
    return { success: false, error: 'Forbidden' };
  }

  try {
    const end = dateRange?.end || new Date();
    const start = dateRange?.start || new Date(end.getTime() - 30 * 24 * 60 * 60 * 1000);

    // Get active team players first. Inactive memberships are excluded so
    // removed/transferred players do not inflate pattern impact metrics.
    const { data: teamMembers, error: teamMembersError } = await supabase
      .from('golf_team_members')
      .select('player_id')
      .eq('team_id', teamId)
      .eq('status', 'active');

    // A failed roster read here does not blank the dashboard — it reports a
    // confident ZERO: no patterns detected, no strokes saved, 0% conversion.
    // That is the number a coach uses to judge whether CoachHelm is worth
    // anything, so a zero it never measured is the most misleading answer this
    // surface can give. A genuinely empty roster still returns the zeros.
    if (teamMembersError) {
      await logServerError(
        `[coachhelmAnalytics] roster read failed — would have reported zero effectiveness it never measured: ${describeError(teamMembersError)}`,
        { action: 'coachhelmAnalytics.roster', featureArea: 'coachhelm' },
      );
      return { success: false, error: "Couldn't load your roster, so these numbers were not calculated. Please try again." };
    }

    if (!teamMembers || teamMembers.length === 0) {
      return {
        success: true,
        data: {
          lifecycle: { detected: 0, confirmed: 0, addressed: 0, resolved: 0, dismissed: 0 },
          totalStrokesSaved: 0,
          patternsDetected: 0,
          patternsAddressed: 0,
          patternsResolved: 0,
          conversionRate: 0,
          topPatterns: [],
          periodStart: start.toISOString(),
          periodEnd: end.toISOString(),
        },
      };
    }

    const playerIds = teamMembers.map((m) => m.player_id);

    // Query patterns. Live schema uses `stroke_impact` (singular); the old
    // plural `strokes_impact` column is empty (0/19562 rows).
    const { data: patterns, error } = await supabase
      .from('golf_patterns_v2')
      .select(`
        id,
        player_id,
        pattern_type,
        conditions,
        stroke_impact,
        lifecycle_state,
        confidence,
        first_detected,
        resolved_at,
        metadata
      `)
      .in('player_id', playerIds)
      .gte('first_detected', start.toISOString());

    if (error) {
      await logServerError(`getPatternImpact pattern query failed: ${error.message}`, {
        action: 'getPatternImpact',
        featureArea: 'coachhelm_analytics',
        extra: { teamId, errorCode: error.code },
      });
      return { success: false, error: error.message };
    }

    // Get player names for top patterns
    const { data: players } = await supabase
      .from('golf_players')
      .select('id, first_name, last_name')
      .in('id', playerIds);

    const playerMap = new Map(
      (players || []).map((p) => [p.id, `${p.first_name} ${p.last_name}`.trim()])
    );

    // Calculate lifecycle counts
    const lifecycle: PatternLifecycle = {
      detected: 0,
      confirmed: 0,
      addressed: 0,
      resolved: 0,
      dismissed: 0,
    };

    let totalStrokesSaved = 0;
    const topPatterns: ImpactfulPattern[] = [];

    for (const pattern of (patterns ?? []) as Array<{
      id: string;
      player_id: string | null;
      pattern_type: string | null;
      conditions: unknown;
      stroke_impact: number | null;
      lifecycle_state: string | null;
      confidence: number | null;
      first_detected: string | null;
      resolved_at: string | null;
      metadata: Record<string, unknown> | null;
    }>) {
      const state = pattern.lifecycle_state || 'detected';
      if (state in lifecycle) {
        lifecycle[state as keyof PatternLifecycle]++;
      }

      // Calculate strokes saved for resolved patterns
      const impact = pattern.stroke_impact;
      if (state === 'resolved' && impact != null) {
        totalStrokesSaved += Math.abs(impact);
      }

      // Build top patterns list
      if (impact != null && Math.abs(impact) > 0.5) {
        const conditionsArr = Array.isArray(pattern.conditions)
          ? (pattern.conditions as Array<Record<string, unknown>>)
          : [];
        const condition = conditionsArr[0];
        const metaDescription = pattern.metadata && typeof pattern.metadata.description === 'string'
          ? pattern.metadata.description
          : null;
        topPatterns.push({
          id: pattern.id,
          description: metaDescription
            ?? `${(condition?.label as string | undefined) ?? 'Pattern'} affecting ${pattern.pattern_type || 'performance'}`,
          playerName: (pattern.player_id && playerMap.get(pattern.player_id)) || 'Unknown Player',
          strokesImpact: impact,
          lifecycleState: state,
          confidence: pattern.confidence || 0,
          detectedAt: pattern.first_detected ?? '',
          resolvedAt: pattern.resolved_at,
        });
      }
    }

    // Sort by stroke impact
    topPatterns.sort((a, b) => Math.abs(b.strokesImpact) - Math.abs(a.strokesImpact));

    const patternsDetected = lifecycle.detected + lifecycle.confirmed + lifecycle.addressed + lifecycle.resolved + lifecycle.dismissed;
    const patternsAddressed = lifecycle.addressed + lifecycle.resolved;
    const patternsResolved = lifecycle.resolved;

    return {
      success: true,
      data: {
        lifecycle,
        totalStrokesSaved,
        patternsDetected,
        patternsAddressed,
        patternsResolved,
        conversionRate: patternsDetected > 0 ? patternsResolved / patternsDetected : 0,
        topPatterns: topPatterns.slice(0, 10),
        periodStart: start.toISOString(),
        periodEnd: end.toISOString(),
      },
    };
  } catch (error) {
    await logServerError(`getPatternImpact failed: ${describeError(error)}`, {
      action: 'getPatternImpact',
      featureArea: 'coachhelm_analytics',
      extra: { teamId },
    });
    return { success: false, error: 'Failed to fetch pattern impact data' };
  }
}

const observedGetPatternImpact = withAdminObserved(
  'getPatternImpact',
  { sport: 'golf', feature: 'coachhelm_analytics' },
  getPatternImpactImpl,
);

export async function getPatternImpact(
  teamId: string,
  dateRange?: DateRange
): Promise<{ success: boolean; data?: PatternImpactData; error?: string }> {
  return observedGetPatternImpact(teamId, dateRange);
}

// ============================================================================
// GET COACHHELM OVERVIEW
// ============================================================================

async function getCoachHelmOverviewImpl(
  teamId: string,
  dateRange?: DateRange
): Promise<{ success: boolean; data?: CoachHelmOverviewData; error?: string }> {
  const supabase = await createClient();
  // Resilient, not raw: a sub-second GoTrue blip must not tell a signed-in
  // coach they are not authenticated. getUserResilient retries a transient
  // auth error once before falling back to a local cookie read — see the
  // 2026-07-29 incident its docblock records, where 292 AuthRetryableFetchErrors
  // took the site down because raw getUser() was trusted at face value.
  const { user } = await getUserResilient(supabase);
  if (!user) {
    return { success: false, error: 'Unauthorized' };
  }

  const access = await verifyTeamAccess(teamId, user.id, supabase);
  if (!access.allowed) {
    return { success: false, error: 'Forbidden' };
  }

  try {
    // The SELECTED window drives the headline counts (totalInsights, action /
    // improvement rates, strokes-saved) so every cockpit figure matches the
    // active range — no fixed-30d leak under a "Last 7 days" header. The default
    // (no dateRange) stays 30 days, so existing callers are unchanged.
    const end = dateRange?.end ?? new Date();
    const windowStart = dateRange?.start ?? new Date(end.getTime() - 30 * 24 * 60 * 60 * 1000);
    const now = end;
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const fourteenDaysAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);
    // The DB read must cover BOTH the selected window AND the fixed 7d/14d
    // week-over-week buckets below, so fetch from whichever start is earlier.
    const fetchStart = windowStart.getTime() < thirtyDaysAgo.getTime() ? windowStart : thirtyDaysAgo;

    // Get active team players (skip transferred / inactive members so they
    // do not inflate team analytics).
    const { data: teamMembers, error: teamMembersError } = await supabase
      .from('golf_team_members')
      .select('player_id')
      .eq('team_id', teamId)
      .eq('status', 'active');

    // A failed roster read here does not blank the dashboard — it reports a
    // confident ZERO: no patterns detected, no strokes saved, 0% conversion.
    // That is the number a coach uses to judge whether CoachHelm is worth
    // anything, so a zero it never measured is the most misleading answer this
    // surface can give. A genuinely empty roster still returns the zeros.
    if (teamMembersError) {
      await logServerError(
        `[coachhelmAnalytics] roster read failed — would have reported zero effectiveness it never measured: ${describeError(teamMembersError)}`,
        { action: 'coachhelmAnalytics.roster', featureArea: 'coachhelm' },
      );
      return { success: false, error: "Couldn't load your roster, so these numbers were not calculated. Please try again." };
    }

    const playerIds = (teamMembers || []).map((m) => m.player_id);

    // Single fetch over the broadest in-memory bin (the selected window OR the
    // fixed 30-day week-over-week span, whichever is wider) covering all the
    // count queries; bucket in memory to avoid sequential round-trips.
    // Visible-truth alignment (rescore partial #5): analytics counts must
    // match what the product actually surfaced — same shared contract as the
    // badge/feed, no hand-rolled predicate to drift.
    // Paginate past the PostgREST 1000-row cap — a wide team window of
    // insights easily exceeds 1000 rows and an unpaginated read would silently
    // under-count totalInsights / action / improvement rates.
    const { data: insightRows, error: insightRowsError } = await fetchAllRowsResult((from, to) =>
      applyInsightVisibility(
        supabase
          .from('golf_coach_insights')
          .select('created_at, action_taken, outcome_status')
          .in('player_id', playerIds),
      )
        .gte('created_at', fetchStart.toISOString())
        .lte('created_at', end.toISOString())
        .order('id', { ascending: true })
        .range(from, to),
      undefined,
      { table: 'golf_coach_insights', action: 'getCoachHelmOverview', feature: 'coachhelm_analytics', sport: 'golf' },
    );
    // Same duty as the roster read above: a failed insights read must not
    // pass silently. The counts below still degrade to zero on error
    // (unchanged from before this fix), but that zero is now logged instead
    // of indistinguishable from "no insights this window".
    if (insightRowsError) {
      await logServerError(
        `[coachhelmAnalytics] insights read failed — would have reported zero effectiveness it never measured: ${describeError(insightRowsError)}`,
        { action: 'coachhelmAnalytics.insights', featureArea: 'coachhelm' },
      );
    }

    // Headline counts use the SELECTED window; the week-over-week deltas stay
    // anchored to fixed 7d/14d-from-now buckets (a "this week" metric, which is
    // range-independent by design).
    const windowStartMs = windowStart.getTime();
    const endMs = end.getTime();
    const sevenMs = sevenDaysAgo.getTime();
    const fourteenMs = fourteenDaysAgo.getTime();

    let totalInsights = 0;
    let insightsThisWeek = 0;
    let insightsLastWeek = 0;
    let actedInsights = 0;
    let improvedInsights = 0;
    let outcomedInsights = 0;
    for (const row of (insightRows ?? []) as Array<{
      created_at: string | null;
      action_taken: boolean | null;
      outcome_status: string | null;
    }>) {
      const ts = row.created_at ? Date.parse(row.created_at) : 0;
      if (ts >= windowStartMs && ts <= endMs) {
        totalInsights++;
        if (row.action_taken) actedInsights++;
        if (row.outcome_status) outcomedInsights++;
        if (row.outcome_status === 'improved') improvedInsights++;
      }
      if (ts >= sevenMs) insightsThisWeek++;
      else if (ts >= fourteenMs) insightsLastWeek++;
    }

    // Active patterns count — single dedicated count (different table).
    const { count: activePatternsCount } = await supabase
      .from('golf_patterns_v2')
      .select('*', { count: 'exact', head: true })
      .in('player_id', playerIds)
      .eq('is_active', true);

    // Query resolved patterns for strokes saved over the SELECTED window. Live
    // schema uses `stroke_impact` (singular); the old plural column is empty.
    const { data: resolvedPatterns } = await supabase
      .from('golf_patterns_v2')
      .select('stroke_impact')
      .in('player_id', playerIds)
      .eq('lifecycle_state', 'resolved')
      .gte('resolved_at', windowStart.toISOString())
      .lte('resolved_at', end.toISOString());

    const strokesSavedEstimate = ((resolvedPatterns ?? []) as Array<{ stroke_impact: number | null }>).reduce(
      (sum, p) => sum + Math.abs(p.stroke_impact ?? 0),
      0,
    );

    // Calculate metrics
    const actionRate = (totalInsights || 0) > 0
      ? ((actedInsights || 0) / (totalInsights || 1))
      : 0;
    const improvementRate = (outcomedInsights || 0) > 0
      ? ((improvedInsights || 0) / (outcomedInsights || 1))
      : 0;
    const insightsChange = (insightsLastWeek || 0) > 0
      ? (((insightsThisWeek || 0) - (insightsLastWeek || 0)) / (insightsLastWeek || 1)) * 100
      : 0;

    // Prediction accuracy — read from the SAME source of truth the
    // effectiveness panel's hero gauge uses (getPredictionPerformance →
    // summary.overallAccuracy, derived from the golf_prediction_model_performance
    // rollup with a paginated raw fallback). Previously this hand-rolled a raw,
    // unpaginated golf_predictions aggregation, producing a DIFFERENT
    // "Prediction Accuracy" number than the hero — the two now match by
    // construction. A failed performance read degrades to 0 here rather than
    // failing the whole overview.
    const performanceResult = await getPredictionPerformance(teamId);
    const predictionAccuracy = performanceResult.success
      ? performanceResult.data?.summary.overallAccuracy ?? 0
      : 0;

    return {
      success: true,
      data: {
        totalInsights: totalInsights || 0,
        actionRate,
        improvementRate,
        predictionAccuracy,
        strokesSavedEstimate,
        activePatternsCount: activePatternsCount || 0,
        insightsThisWeek: insightsThisWeek || 0,
        insightsChange,
        lastUpdated: now.toISOString(),
      },
    };
  } catch (error) {
    await logServerError(`getCoachHelmOverview failed: ${describeError(error)}`, {
      action: 'getCoachHelmOverview',
      featureArea: 'coachhelm_analytics',
      extra: { teamId },
    });
    // Surface the error rather than silently masking it as empty state.
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to load CoachHelm overview',
    };
  }
}

const observedGetCoachHelmOverview = withAdminObserved(
  'getCoachHelmOverview',
  { sport: 'golf', feature: 'coachhelm_analytics' },
  getCoachHelmOverviewImpl,
);

export async function getCoachHelmOverview(
  teamId: string,
  dateRange?: DateRange
): Promise<{ success: boolean; data?: CoachHelmOverviewData; error?: string }> {
  return observedGetCoachHelmOverview(teamId, dateRange);
}

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

function formatInsightType(type: string): string {
  const typeMap: Record<string, string> = {
    scoring_decline: 'Scoring Decline',
    stat_regression: 'Stat Regression',
    tournament_pressure: 'Tournament Pressure',
    plateau: 'Performance Plateau',
    bubble_player: 'Bubble Player',
    surge_player: 'Surge Player',
    streak: 'Streak Pattern',
    recurring_weakness: 'Recurring Weakness',
    closing_holes: 'Closing Holes',
    par_3_issues: 'Par 3 Issues',
    team_trend: 'Team Trend',
  };
  return typeMap[type] || type.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatErrorCategory(category: string): string {
  const categoryMap: Record<string, string> = {
    overconfident: 'Overconfident',
    underconfident: 'Underconfident',
    systematic_bias: 'Systematic Bias',
    outlier_event: 'Outlier Event',
    data_quality: 'Data Quality',
    model_limitation: 'Model Limitation',
    external_factor: 'External Factor',
  };
  return categoryMap[category] || category.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function calculateEffectivenessScore(
  actedUpon: number,
  generated: number,
  improved: number,
  withOutcome: number
): number {
  const actionRate = generated > 0 ? actedUpon / generated : 0;
  const improvementRate = withOutcome > 0 ? improved / withOutcome : 0;
  // Effectiveness = (action_rate * 0.3) + (improvement_rate * 0.7)
  return actionRate * 0.3 + improvementRate * 0.7;
}

// Calculate from raw insights if aggregated data not available
async function calculateInsightEffectivenessFromInsights(
  teamId: string,
  start: Date,
  end: Date
): Promise<{ success: boolean; data?: InsightEffectivenessData; error?: string }> {
  const supabase = await createClient();

  try {
    // Get team players
    const { data: teamMembers } = await supabase
      .from('golf_team_members')
      .select('player_id')
      .eq('team_id', teamId);

    if (!teamMembers || teamMembers.length === 0) {
      // Genuine "no players on this team" — return empty aggregates, not an error.
      return { success: true, data: generateMockInsightEffectiveness(start, end) };
    }

    const playerIds = teamMembers.map((m) => m.player_id);

    // Query insights — paginate past the PostgREST 1000-row cap so a large
    // team window isn't silently truncated into wrong effectiveness aggregates.
    const { data: insights, error } = await fetchAllRowsResult((from, to) =>
      applyInsightVisibility(
        supabase
          .from('golf_coach_insights')
          .select('insight_type, status, action_taken, outcome_status')
          .in('player_id', playerIds),
      )
        .gte('created_at', start.toISOString())
        .lte('created_at', end.toISOString())
        .order('id', { ascending: true })
        .range(from, to),
      undefined,
      { table: 'golf_coach_insights', action: 'getInsightEffectiveness', feature: 'coachhelm_analytics', sport: 'golf' },
    );

    if (error) {
      // fetchAllRowsResult narrows the error to { message }, so the PostgREST
      // `code` field is no longer in the static type — log just the message.
      await logServerError(`calculateInsightEffectivenessFromInsights query failed: ${error.message}`, {
        action: 'calculateInsightEffectivenessFromInsights',
        featureArea: 'coachhelm_analytics',
        extra: { teamId },
      });
      return { success: false, error: error.message };
    }

    if (!insights || insights.length === 0) {
      // Genuine empty — no insights yet in the range.
      return { success: true, data: generateMockInsightEffectiveness(start, end) };
    }

    // Aggregate by type
    const byTypeMap = new Map<string, InsightTypeMetrics>();

    for (const insight of insights) {
      const type = insight.insight_type || 'unknown';
      const existing = byTypeMap.get(type) || {
        insightType: formatInsightType(type),
        insightsGenerated: 0,
        insightsDismissed: 0,
        insightsActedUpon: 0,
        insightsWithOutcome: 0,
        outcomesImproved: 0,
        outcomesNoChange: 0,
        outcomesWorsened: 0,
        actionRate: 0,
        improvementRate: 0,
        effectivenessScore: 0,
      };

      existing.insightsGenerated++;
      if (insight.status === 'dismissed') existing.insightsDismissed++;
      if (insight.action_taken) existing.insightsActedUpon++;
      if (insight.outcome_status) {
        existing.insightsWithOutcome++;
        if (insight.outcome_status === 'improved') existing.outcomesImproved++;
        else if (insight.outcome_status === 'no_change') existing.outcomesNoChange++;
        else if (insight.outcome_status === 'worsened') existing.outcomesWorsened++;
      }

      byTypeMap.set(type, existing);
    }

    // Calculate rates
    const byType = Array.from(byTypeMap.values()).map((m) => ({
      ...m,
      actionRate: m.insightsGenerated > 0 ? m.insightsActedUpon / m.insightsGenerated : 0,
      improvementRate: m.insightsWithOutcome > 0 ? m.outcomesImproved / m.insightsWithOutcome : 0,
      effectivenessScore: calculateEffectivenessScore(
        m.insightsActedUpon,
        m.insightsGenerated,
        m.outcomesImproved,
        m.insightsWithOutcome
      ),
    }));

    // Calculate overall
    const totals = byType.reduce(
      (acc, m) => ({
        totalGenerated: acc.totalGenerated + m.insightsGenerated,
        totalActedUpon: acc.totalActedUpon + m.insightsActedUpon,
        totalWithOutcome: acc.totalWithOutcome + m.insightsWithOutcome,
        totalImproved: acc.totalImproved + m.outcomesImproved,
      }),
      { totalGenerated: 0, totalActedUpon: 0, totalWithOutcome: 0, totalImproved: 0 }
    );

    return {
      success: true,
      data: {
        byType: byType.sort((a, b) => b.effectivenessScore - a.effectivenessScore),
        overall: {
          ...totals,
          overallActionRate: totals.totalGenerated > 0
            ? totals.totalActedUpon / totals.totalGenerated
            : 0,
          overallImprovementRate: totals.totalWithOutcome > 0
            ? totals.totalImproved / totals.totalWithOutcome
            : 0,
          overallEffectivenessScore: calculateEffectivenessScore(
            totals.totalActedUpon,
            totals.totalGenerated,
            totals.totalImproved,
            totals.totalWithOutcome
          ),
        },
        periodStart: start.toISOString(),
        periodEnd: end.toISOString(),
      },
    };
  } catch (error) {
    await logServerError(`calculateInsightEffectivenessFromInsights failed: ${describeError(error)}`, {
      action: 'calculateInsightEffectivenessFromInsights',
      featureArea: 'coachhelm_analytics',
      extra: { teamId },
    });
    return { success: false, error: 'Failed to calculate insight effectiveness' };
  }
}

// Calculate from raw predictions if aggregated data not available
async function calculatePredictionPerformanceFromPredictions(
  teamId: string,
  start: Date,
  end: Date
): Promise<{ success: boolean; data?: PredictionPerformanceData; error?: string }> {
  const supabase = await createClient();

  try {
    // Get team players
    const { data: teamMembers } = await supabase
      .from('golf_team_members')
      .select('player_id')
      .eq('team_id', teamId);

    if (!teamMembers || teamMembers.length === 0) {
      return { success: true, data: generateMockPredictionPerformance(start, end) };
    }

    const playerIds = teamMembers.map((m) => m.player_id);

    // Query predictions — paginate past the PostgREST 1000-row cap. Order by the
    // unique `id` for STABLE page boundaries (the downstream aggregation buckets
    // by date via a Map, so it does not rely on chronological row order).
    const { data: predictions, error } = await fetchAllRowsResult((from, to) =>
      supabase
        .from('golf_predictions')
        .select('created_at, validated_at, was_accurate, confidence, predicted_value, predicted_low, predicted_high, actual_value, error_category')
        .in('player_id', playerIds)
        .gte('created_at', start.toISOString())
        .lte('created_at', end.toISOString())
        .order('id', { ascending: true })
        .range(from, to),
      undefined,
      { table: 'golf_predictions', action: 'getPredictionPerformance', feature: 'coachhelm_analytics', sport: 'golf' },
    );

    if (error) {
      // fetchAllRowsResult narrows the error to { message }, so the PostgREST
      // `code` field is no longer in the static type — log just the message.
      await logServerError(`calculatePredictionPerformanceFromPredictions query failed: ${error.message}`, {
        action: 'calculatePredictionPerformanceFromPredictions',
        featureArea: 'coachhelm_analytics',
        extra: { teamId },
      });
      return { success: false, error: error.message };
    }

    if (!predictions || predictions.length === 0) {
      return { success: true, data: generateMockPredictionPerformance(start, end) };
    }

    // Group by date for accuracy over time
    const byDate = new Map<string, { total: number; validated: number; accuracySum: number }>();
    const confidenceBuckets = new Map<number, { count: number; accurateCount: number }>();
    const errorCategories = new Map<string, number>();

    let totalPredictions = 0;
    let validatedPredictions = 0;
    let totalAccuracy = 0;
    let totalError = 0;
    let errorSampleCount = 0;
    let overconfident = 0;
    let underconfident = 0;

    for (const pred of predictions) {
      // A retired invalid-horizon prediction could never validate; it is not
      // a prediction made, let alone a miss.
      if (pred.error_category && RETIRED_PREDICTION_CATEGORIES.has(pred.error_category)) continue;
      const date = pred.created_at?.split('T')[0] || 'unknown';
      const existing = byDate.get(date) || { total: 0, validated: 0, accuracySum: 0 };
      existing.total++;
      totalPredictions++;

      // Same rule as the rollup writer: graded = a real actual on a live row.
      // A validated_at with no actual (415 legacy rows) is not a miss.
      if (isGradedPrediction(pred)) {
        existing.validated++;
        validatedPredictions++;
        const accurate = landedInInterval(pred) ?? pred.was_accurate === true;
        const accuracy = accurate ? 1 : 0;
        existing.accuracySum += accuracy;
        totalAccuracy += accuracy;
        totalError += Math.abs((pred.predicted_value || 0) - Number(pred.actual_value));
        errorSampleCount++;

        // Confidence calibration
        const confidence = pred.confidence || 0.5;
        const bucket = Math.min(4, Math.max(0, Math.floor(confidence * 5)));
        const bucketData = confidenceBuckets.get(bucket) || { count: 0, accurateCount: 0 };
        bucketData.count++;
        if (accurate) bucketData.accurateCount++;
        confidenceBuckets.set(bucket, bucketData);

        // Error categories
        if (pred.error_category) {
          errorCategories.set(pred.error_category, (errorCategories.get(pred.error_category) || 0) + 1);
          if (pred.error_category === 'overconfident') overconfident++;
          if (pred.error_category === 'underconfident') underconfident++;
        }
      }

      byDate.set(date, existing);
    }

    // Build accuracy over time array
    const accuracyOverTime: PredictionAccuracyPoint[] = Array.from(byDate.entries()).map(([date, data]) => ({
      date,
      accuracyRate: data.validated > 0 ? data.accuracySum / data.validated : 0,
      predictionsMade: data.total,
      predictionsValidated: data.validated,
    }));

    // Build calibration buckets
    const calibration: ConfidenceBucket[] = [
      { range: '0-20%', minConfidence: 0, maxConfidence: 0.2, predictionsCount: 0, actualAccuracy: 0, expectedAccuracy: 0.1, calibrationError: 0 },
      { range: '20-40%', minConfidence: 0.2, maxConfidence: 0.4, predictionsCount: 0, actualAccuracy: 0, expectedAccuracy: 0.3, calibrationError: 0 },
      { range: '40-60%', minConfidence: 0.4, maxConfidence: 0.6, predictionsCount: 0, actualAccuracy: 0, expectedAccuracy: 0.5, calibrationError: 0 },
      { range: '60-80%', minConfidence: 0.6, maxConfidence: 0.8, predictionsCount: 0, actualAccuracy: 0, expectedAccuracy: 0.7, calibrationError: 0 },
      { range: '80-100%', minConfidence: 0.8, maxConfidence: 1.0, predictionsCount: 0, actualAccuracy: 0, expectedAccuracy: 0.9, calibrationError: 0 },
    ];

    for (const [bucket, data] of confidenceBuckets.entries()) {
      if (bucket >= 0 && bucket < calibration.length) {
        const cal = calibration[bucket];
        if (cal) {
          cal.predictionsCount = data.count;
          cal.actualAccuracy = data.count > 0 ? data.accurateCount / data.count : 0;
          cal.calibrationError = Math.abs(cal.actualAccuracy - cal.expectedAccuracy);
        }
      }
    }

    // Build error distribution
    const totalErrors = Array.from(errorCategories.values()).reduce((sum, c) => sum + c, 0);
    const errorDistribution: ErrorDistribution[] = Array.from(errorCategories.entries()).map(([cat, count]) => ({
      category: formatErrorCategory(cat),
      count,
      percentage: totalErrors > 0 ? (count / totalErrors) * 100 : 0,
    }));

    // Calculate calibration score
    const calibrationScore = calibration.reduce((sum, b) => sum + b.calibrationError, 0) / calibration.length;

    return {
      success: true,
      data: {
        accuracyOverTime,
        calibration,
        errorDistribution,
        summary: {
          totalPredictions,
          validatedPredictions,
          overallAccuracy: validatedPredictions > 0 ? totalAccuracy / validatedPredictions : 0,
          meanAbsoluteError: errorSampleCount > 0 ? totalError / errorSampleCount : 0,
          calibrationScore: 1 - calibrationScore,
          overconfidenceRate: validatedPredictions > 0 ? overconfident / validatedPredictions : 0,
          underconfidenceRate: validatedPredictions > 0 ? underconfident / validatedPredictions : 0,
        },
        periodStart: start.toISOString(),
        periodEnd: end.toISOString(),
      },
    };
  } catch (error) {
    await logServerError(`calculatePredictionPerformanceFromPredictions failed: ${describeError(error)}`, {
      action: 'calculatePredictionPerformanceFromPredictions',
      featureArea: 'coachhelm_analytics',
      extra: { teamId },
    });
    return { success: false, error: 'Failed to calculate prediction performance' };
  }
}

// Mock data generators for empty states
function generateMockInsightEffectiveness(start: Date, end: Date): InsightEffectivenessData {
  return {
    byType: [],
    overall: {
      totalGenerated: 0,
      totalActedUpon: 0,
      totalWithOutcome: 0,
      totalImproved: 0,
      overallActionRate: 0,
      overallImprovementRate: 0,
      overallEffectivenessScore: 0,
    },
    periodStart: start.toISOString(),
    periodEnd: end.toISOString(),
  };
}

function generateMockPredictionPerformance(start: Date, end: Date): PredictionPerformanceData {
  return {
    accuracyOverTime: [],
    calibration: [
      { range: '0-20%', minConfidence: 0, maxConfidence: 0.2, predictionsCount: 0, actualAccuracy: 0, expectedAccuracy: 0.1, calibrationError: 0 },
      { range: '20-40%', minConfidence: 0.2, maxConfidence: 0.4, predictionsCount: 0, actualAccuracy: 0, expectedAccuracy: 0.3, calibrationError: 0 },
      { range: '40-60%', minConfidence: 0.4, maxConfidence: 0.6, predictionsCount: 0, actualAccuracy: 0, expectedAccuracy: 0.5, calibrationError: 0 },
      { range: '60-80%', minConfidence: 0.6, maxConfidence: 0.8, predictionsCount: 0, actualAccuracy: 0, expectedAccuracy: 0.7, calibrationError: 0 },
      { range: '80-100%', minConfidence: 0.8, maxConfidence: 1.0, predictionsCount: 0, actualAccuracy: 0, expectedAccuracy: 0.9, calibrationError: 0 },
    ],
    errorDistribution: [],
    summary: {
      totalPredictions: 0,
      validatedPredictions: 0,
      overallAccuracy: 0,
      meanAbsoluteError: 0,
      calibrationScore: 0,
      overconfidenceRate: 0,
      underconfidenceRate: 0,
    },
    periodStart: start.toISOString(),
    periodEnd: end.toISOString(),
  };
}

// generateMockPatternImpact was removed — errors now surface as
// { success: false, error } instead of silently masking as mock data.

// ============================================================================
// INSIGHT TRUST SIGNALS (P1-12 — effectiveness event ledger rollup)
// ============================================================================

/**
 * Roll up trust signals for a set of insight ids for the analytics surface.
 *
 * Auth follows the verifyTeamAccess pattern used throughout this file: the
 * caller must be authenticated, and must have team access to EVERY team that
 * owns one of the requested insights. We resolve those owning teams from
 * `golf_coach_insights.team_id` and gate on all of them — an insight whose team
 * the caller cannot access (or an id that resolves to no insight) makes the
 * whole request Forbidden, so trust data never leaks across teams.
 *
 * On success returns a plain `Record<insightId, TrustSignal>` (server-action
 * boundaries serialize plain objects, not Maps).
 */
async function getInsightTrustSignalsImpl(
  insightIds: string[],
): Promise<{ success: true; signals: Record<string, TrustSignal> } | { success: false; error: string }> {
  const supabase = await createClient();
  // Resilient, not raw: a sub-second GoTrue blip must not tell a signed-in
  // coach they are not authenticated. getUserResilient retries a transient
  // auth error once before falling back to a local cookie read — see the
  // 2026-07-29 incident its docblock records, where 292 AuthRetryableFetchErrors
  // took the site down because raw getUser() was trusted at face value.
  const { user } = await getUserResilient(supabase);
  if (!user) {
    return { success: false, error: 'Unauthorized' };
  }

  // Dedupe + drop falsy ids before any DB work.
  const ids = Array.from(new Set((insightIds ?? []).filter((id): id is string => !!id)));
  if (ids.length === 0) {
    return { success: true, signals: {} };
  }

  try {
    // Resolve the owning team(s) for the requested insights.
    const { data: rows, error: insightErr } = await supabase
      .from('golf_coach_insights')
      .select('id, team_id')
      .in('id', ids);

    if (insightErr) {
      await logServerError(`getInsightTrustSignals insight lookup failed: ${insightErr.message}`, {
        action: 'getInsightTrustSignals',
        featureArea: 'coachhelm_analytics',
        extra: { count: ids.length, errorCode: insightErr.code },
      });
      return { success: false, error: insightErr.message };
    }

    // Every requested id must resolve to a real insight with a team_id, and the
    // caller must have access to each of those teams.
    const foundIds = new Set((rows ?? []).map((r) => r.id));
    if (ids.some((id) => !foundIds.has(id))) {
      return { success: false, error: 'Forbidden' };
    }

    // An insight with no team_id can't be access-scoped → deny rather than leak.
    if ((rows ?? []).some((r) => !r.team_id)) {
      return { success: false, error: 'Forbidden' };
    }

    const teamIds = Array.from(
      new Set((rows ?? []).map((r) => r.team_id).filter((t): t is string => !!t)),
    );
    for (const teamId of teamIds) {
      const access = await verifyTeamAccess(teamId, user.id, supabase);
      if (!access.allowed) {
        return { success: false, error: 'Forbidden' };
      }
    }

    // Counts come ONLY from real ledger rows — this rollup cannot invent
    // exposure/action/outcome that did not happen.
    const signalMap = await getInsightEffectivenessSignals(ids);
    const signals: Record<string, TrustSignal> = {};
    for (const [id, signal] of signalMap) {
      signals[id] = signal;
    }
    return { success: true, signals };
  } catch (error) {
    await logServerError(
      `getInsightTrustSignals threw: ${describeError(error)}`,
      { action: 'getInsightTrustSignals', featureArea: 'coachhelm_analytics' },
    );
    return { success: false, error: 'Failed to fetch insight trust signals' };
  }
}

const observedGetInsightTrustSignals = withAdminObserved(
  'getInsightTrustSignals',
  { sport: 'golf', feature: 'coachhelm_analytics' },
  getInsightTrustSignalsImpl,
);

export async function getInsightTrustSignals(
  insightIds: string[],
): Promise<{ success: true; signals: Record<string, TrustSignal> } | { success: false; error: string }> {
  return observedGetInsightTrustSignals(insightIds);
}
