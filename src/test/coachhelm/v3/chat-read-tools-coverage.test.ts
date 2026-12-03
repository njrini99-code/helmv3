import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CoachChatContext } from '@/lib/coachhelm/v3/chat/context';

// getPlayerInsights (A6 top-N audit) now routes through the canonical
// rank->collapse->dedupe pipeline, which loads the player's real coach
// weights + active goals — both hit their own tables via a fresh client, so
// they must be mocked the same way insight-delivery.ts's own tests mock them.
vi.mock('@/lib/coachhelm/v3/ranking/score', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/coachhelm/v3/ranking/score')>();
  return { ...actual, loadCoachWeightsForPlayer: vi.fn(async () => ({})) };
});
vi.mock('@/lib/coachhelm/v3/goals/loader', () => ({
  loadActiveGoals: vi.fn(async () => []),
}));
vi.mock('@/app/golf/actions/insight-delivery-ranking', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/app/golf/actions/insight-delivery-ranking')>();
  return { ...actual, rankEvidenceInsights: vi.fn(actual.rankEvidenceInsights) };
});

import { getFocusAreas, getOpenTasks, getPlayerInsights, getTeamMetricRanking } from '@/lib/coachhelm/v3/chat/read-tools';
import { rankEvidenceInsights } from '@/app/golf/actions/insight-delivery-ranking';
import { loadActiveGoals } from '@/lib/coachhelm/v3/goals/loader';

type QueryResult = { data: unknown; error: unknown };

function player(id: string, firstName: string, lastName: string) {
  return {
    id,
    name: `${firstName} ${lastName}`,
    first_name: firstName,
    last_name: lastName,
    graduation_year: null,
  };
}

const roster = [
  player('p1', 'Avery', 'Stone'),
  player('p2', 'Blake', 'Reed'),
  player('p3', 'Casey', 'Jones'),
  player('p4', 'Drew', 'Mills'),
];

const ctx: CoachChatContext = {
  coach_id: 'coach-1',
  user_id: 'user-1',
  team_id: 'team-1',
  team_name: 'Helm University',
  timezone: 'America/New_York',
  roster,
};

/**
 * Fluent PostgREST double with one queued response per `from(table)` call.
 * Assertions stay on the envelopes returned by the real read tools; the
 * double only replaces the external database boundary.
 */
function sbWith(script: Record<string, Array<Partial<QueryResult>>>) {
  const queues = new Map(
    Object.entries(script).map(([table, results]) => [
      table,
      results.map((result) => ({ data: result.data ?? null, error: result.error ?? null })),
    ]),
  );

  return {
    from: vi.fn((table: string) => {
      const result = queues.get(table)?.shift() ?? { data: [], error: null };
      const chain: Record<string, unknown> = {};
      for (const method of ['select', 'eq', 'in', 'order', 'gte', 'lte', 'neq', 'limit', 'range', 'or']) {
        chain[method] = vi.fn(() => chain);
      }
      chain.maybeSingle = vi.fn(async () => result);
      chain.then = (
        resolve: (value: QueryResult) => unknown,
        reject?: (reason: unknown) => unknown,
      ) => Promise.resolve(result).then(resolve, reject);
      return chain;
    }),
  } as never;
}

afterEach(() => {
  vi.useRealTimers();
});

describe('CoachHelm read tools — sourced envelope contracts', () => {

  it('orders a higher-is-better team metric and reports missing teammates', async () => {
    const envelope = await getTeamMetricRanking(
      sbWith({
        golf_player_stats_cache: [{
          data: [
            { player_id: 'p1', gir_percentage: 55, greens_total: 90, updated_at: '2026-08-17T12:00:00Z' },
            { player_id: 'p2', gir_percentage: 65, greens_total: 90, updated_at: '2026-08-17T12:00:00Z' },
            { player_id: 'p3', gir_percentage: null, greens_total: 90, updated_at: '2026-08-17T12:00:00Z' },
          ],
        }],
      }),
      ctx,
      { metric_id: 'gir_pct' },
    );

    expect(envelope.measurements.map((measurement) => measurement.entity.id)).toEqual(['p2', 'p1', 'p3']);
    expect(envelope.coverage).toBe('partial');
    expect(envelope.coverage_note).toContain('Casey Jones');
    expect(envelope.coverage_note).toContain('Drew Mills');
  });

  it('ranks with the goals this coach may see: not a private goal and not another team\'s (audit sweep 2026-12-02)', async () => {
    const goal = (id: string, over: Record<string, unknown>) => ({ id, team_id: 'team-1', creator_role: 'coach', shared_with_coach: false, ...over });
    vi.mocked(loadActiveGoals).mockResolvedValueOnce([
      goal('coach-set', {}),
      goal('shared', { creator_role: 'player', shared_with_coach: true }),
      goal('private', { creator_role: 'player' }),
      goal('other-team', { team_id: 'team-2' }),
    ] as never);
    vi.mocked(rankEvidenceInsights).mockClear();
    await getPlayerInsights(sbWith({ golf_coach_insights: [{ data: [] }] }), ctx, { player_id: 'p1', limit: 5 });
    const goalsArg = vi.mocked(rankEvidenceInsights).mock.calls[0]?.[2] as Array<{ id: string }>;
    expect(goalsArg.map((x) => x.id)).toEqual(['coach-set', 'shared']);
  });

  it('returns only the evidence fields the chat may cite from an insight', async () => {
    const envelope = await getPlayerInsights(
      sbWith({
        golf_coach_insights: [{
          data: [{
            id: 'insight-1',
            player_id: 'p1',
            insight_type: 'trend',
            category: 'putting',
            title: 'Inside six feet',
            // The stored body ends with the generators' two template sentences: neither is a finding, so neither is handed over.
            content: 'Conversion improved. Make rate is off its benchmark. Likely cause inferred from the aggregate, not a measured shot sequence. Target make rate in the next practice block.',
            // strokes_impact/confidence/metric are the eligibility floor
            // `mapRowToRankable` (insight-delivery-ranking.ts) applies — a row
            // missing any of them can't be scored, so it can't be ranked into
            // this tool's output either (A6: same floor as the feed).
            evidence: {
              metric_label: 'Make rate',
              your_value_display: '82%',
              comparison_label: 'Team average',
              comparison_value: 74,
              sample_n: 38,
              window_end: '2026-08-16',
              strokes_impact: 0.6,
              confidence: 0.8,
              metric: 'putts_made_5_10ft_pct',
              diagnosis: { root_cause: 'Make rate is off its benchmark. Likely cause inferred from the aggregate, not a measured shot sequence', recommended_action: 'Target make rate in the next practice block' },
            },
            lifecycle_state: 'detected',
            status: 'active',
            priority: 'medium',
            created_at: '2026-08-17T12:00:00Z',
            updated_at: '2026-08-17T12:00:00Z',
          }],
        }],
      }),
      ctx,
      { player_id: 'p1', limit: 5 },
    );

    expect((envelope.detail as { insights: unknown[] }).insights).toEqual([
      {
        insight_id: 'insight-1',
        type: 'trend',
        category: 'putting',
        title: 'Inside six feet',
        content: 'Conversion improved.',
        metric_label: 'Make rate',
        value_display: '82%',
        // What the read measured (the lead's decision of 11 Nov 2026): what it is read against, its sample and its window's end.
        comparison_label: 'Team average',
        comparison_value: 74,
        sample_size: 38,
        window_end: '2026-08-16',
        created_at: '2026-08-17T12:00:00Z',
      },
    ]);
    expect(JSON.stringify(envelope)).not.toMatch(/off its benchmark|next practice block|root_cause|recommended_action/);
  });

  it('ranks by the canonical composite, not DB/array order (A6 revert-check)', async () => {
    // Five recent, low-impact rows come FIRST in array/DB order; one older,
    // high-impact row comes LAST. The pre-fix code trusted `created_at DESC`
    // order straight from the DB and just sliced to `limit` — under that
    // behavior the low-impact rows would win and the high-impact row (last
    // in the array, and outside a small limit) would never surface. The fix
    // re-ranks every candidate by the shared composite before slicing, so
    // the high-impact row must win regardless of its position in the array.
    const lowImpactRows = Array.from({ length: 5 }, (_, i) => ({
      id: `low-${i}`,
      player_id: 'p1',
      insight_type: 'trend',
      category: 'putting',
      title: `Low impact ${i}`,
      content: 'Minor.',
      evidence: {
        metric_label: 'Make rate',
        your_value_display: '50%',
        strokes_impact: 0.1,
        confidence: 0.4,
        metric: `putts_low_${i}`,
      },
      lifecycle_state: 'detected',
      status: 'active',
      priority: 'medium',
      created_at: `2026-09-2${i}T12:00:00Z`,
      updated_at: `2026-09-2${i}T12:00:00Z`,
    }));
    const importantRow = {
      id: 'important-1',
      player_id: 'p1',
      insight_type: 'trend',
      category: 'putting',
      title: 'Three-putt rate spiking',
      content: 'Big impact.',
      evidence: {
        metric_label: 'Three-putt rate',
        your_value_display: '18%',
        strokes_impact: 2.5,
        confidence: 0.95,
        metric: 'three_putt_rate',
      },
      lifecycle_state: 'detected',
      status: 'active',
      priority: 'medium',
      created_at: '2026-08-01T12:00:00Z',
      updated_at: '2026-08-01T12:00:00Z',
    };

    const envelope = await getPlayerInsights(
      sbWith({
        golf_coach_insights: [{ data: [...lowImpactRows, importantRow] }],
      }),
      ctx,
      { player_id: 'p1', limit: 3 },
    );

    const insights = (envelope.detail as { insights: Array<{ insight_id: string }> }).insights;
    expect(insights).toHaveLength(3);
    expect(insights[0]?.insight_id).toBe('important-1');
  });

  it('labels active focus areas with the roster player name', async () => {
    const envelope = await getFocusAreas(
      sbWith({
        golf_player_focus_areas: [{
          data: [{
            id: 'focus-1',
            player_id: 'p2',
            title: 'Start line',
            area_type: 'putting',
            status: 'active',
            target_metric: 'putt_start_line',
            current_value: 40,
            target_value: 60,
            target_date: '2026-09-01',
            started_at: '2026-08-01',
            updated_at: '2026-08-17T12:00:00Z',
          }],
        }],
      }),
      ctx,
      { player_id: 'p2' },
    );

    expect((envelope.detail as { focus_areas: Array<{ player_name: string }> }).focus_areas[0]?.player_name).toBe('Blake Reed');
  });

  it('decides overdue status in the team timezone rather than UTC', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-08-18T01:00:00.000Z')); // Aug 17 in New York.

    const envelope = await getOpenTasks(
      sbWith({
        golf_tasks: [{
          data: [
            { id: 'today', title: 'Due today', due_date: '2026-08-17', status: 'open', priority: 'normal', task_type: 'team' },
            { id: 'late', title: 'Already late', due_date: '2026-08-16', status: 'open', priority: 'high', task_type: 'team' },
          ],
        }],
      }),
      ctx,
    );

    const tasks = (envelope.detail as { tasks: Array<{ task_id: string; overdue: boolean }> }).tasks;
    expect(tasks).toEqual([
      expect.objectContaining({ task_id: 'today', overdue: false }),
      expect.objectContaining({ task_id: 'late', overdue: true }),
    ]);
    expect(envelope.summary).toBe('2 open tasks, 1 overdue.');
  });
});
