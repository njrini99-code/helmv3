import 'server-only';
import { createClient } from '@/lib/supabase/server';
import { practiceRpc, practiceTables } from '@/lib/golf/practice-db';
import { isPracticeMissing } from '@/lib/golf/practice-errors';
import { readGolfPlayerProfiles } from '@/lib/golf/player-profiles';
import { parseScoreFormat, scoreText, type DrillResult, type ScoreFormat, type ScoredDrill } from '@/lib/golf/practice-scores';
import { formatWith } from '../lib/dates';
import { chLogServer } from '../lib/track-server';
import { loadTeamZone } from './season';

/**
 * Practice F5, scored drills: the reads. Scoring is an addition to a page, never the page: every read here that fails or meets a
 * database without `20261201140000` answers null, and the page draws without scoring (a failure is logged; a missing table is not).
 */

/** The plan's scored drills and the results the viewer may read: a coach, the plan's; a player, their own last few per drill. */
export interface ChPlanScores {
  drills: ScoredDrill[];
  results: DrillResult[];
  /** First names by player id, for a coach's Run (a player sees only their own). */
  names: Record<string, string>;
}

/** A drill page's scoring: the format, and the team's recent results, newest first. */
export interface ChDrillScoring {
  format: ScoreFormat | null;
  results: Array<{ id: string; name: string; score: string; when: string }>;
}

type ResultRow = { id: string; plan_id: string; block_id: string; drill_id: string; player_id: string; format: 'makes' | 'points'; value: number; attempts: number | null; entered_at: string };
const RESULT_COLUMNS = 'id, plan_id, block_id, drill_id, player_id, format, value, attempts, entered_at';
const toResult = (r: ResultRow): DrillResult => ({ id: r.id, planId: r.plan_id, blockId: r.block_id, drillId: r.drill_id, playerId: r.player_id, format: r.format, value: r.value, attempts: r.attempts, enteredAt: r.entered_at });

function unread(read: string, error: { code?: string | null; message: string }): null {
  if (!isPracticeMissing(error.code)) chLogServer('practice.scores', read, error, 'practice_plans');
  return null;
}

/** How many of a player's own results each drill shows them. */
const MINE_PER_DRILL = 5;

export async function loadPlanScores(planId: string, viewer: { role: 'coach' } | { role: 'player'; playerId: string }): Promise<ChPlanScores | null> {
  const sb = await createClient();
  const { data, error } = await practiceRpc(sb, 'golf_practice_plan_scored_drills', { p_plan: planId });
  if (error) return unread('scored drills', error);
  const rows = (Array.isArray(data) ? data : []) as Array<{ team_id: string; block_id: string; drill_id: string; name: string; score_format: unknown; scoring: unknown }>;
  const drills: ScoredDrill[] = rows.flatMap((r) => {
    const format = parseScoreFormat(r.score_format);
    const outcomes = Array.isArray(r.scoring) ? (r.scoring as Array<{ label?: unknown; points?: unknown }>).filter((o): o is { label: string; points: number } => typeof o.label === 'string' && Number.isInteger(o.points)) : [];
    return format ? [{ blockId: r.block_id, drillId: r.drill_id, name: r.name, format, outcomes }] : [];
  });
  if (!drills.length) return { drills, results: [], names: {} };
  const teamId = rows[0]!.team_id;
  const db = practiceTables(sb);
  if (viewer.role === 'player') {
    const ids = [...new Set(drills.map((d) => d.drillId))];
    // chunk-audit-bounded: the scored drills of one plan, a handful
    const mine = await db.from('golf_practice_drill_results').select(RESULT_COLUMNS).eq('player_id', viewer.playerId).in('drill_id', ids).order('entered_at', { ascending: false }).limit(ids.length * MINE_PER_DRILL + MINE_PER_DRILL);
    if (mine.error) return unread('my results', mine.error);
    const results = ((mine.data ?? []) as ResultRow[]).map(toResult);
    const kept = ids.flatMap((id) => results.filter((r) => r.drillId === id).slice(0, MINE_PER_DRILL));
    return { drills, results: kept, names: {} };
  }
  const [plan, profiles] = await Promise.all([db.from('golf_practice_drill_results').select(RESULT_COLUMNS).eq('plan_id', planId).limit(500), readGolfPlayerProfiles(sb, { teamIds: [teamId] })]);
  if (plan.error) return unread('plan results', plan.error);
  // Names are a label: unread, Run still takes scores and says "Player".
  if (profiles.error) chLogServer('practice.scores', 'names', profiles.error, 'practice_plans');
  const names: Record<string, string> = {};
  for (const p of profiles.data ?? []) names[p.id] = [p.first_name, p.last_name].filter(Boolean).join(' ') || 'Player';
  return { drills, results: ((plan.data ?? []) as ResultRow[]).map(toResult), names };
}

/** A coach's drill page. Null: scoring can't be shown here (not on this database yet, or a read failed), and the page goes on without it. */
export async function loadDrillScoring(teamId: string, drillId: string): Promise<ChDrillScoring | null> {
  const sb = await createClient();
  const db = practiceTables(sb);
  const [drill, results] = await Promise.all([
    db.from('golf_team_drills').select('score_format').eq('team_id', teamId).eq('id', drillId).maybeSingle(),
    db.from('golf_practice_drill_results').select(RESULT_COLUMNS).eq('team_id', teamId).eq('drill_id', drillId).order('entered_at', { ascending: false }).limit(20),
  ]);
  if (drill.error) return unread('drill format', drill.error);
  if (results.error) return unread('drill results', results.error);
  if (!drill.data) return null;
  const rows = (results.data ?? []) as ResultRow[];
  const [profiles, zone] = await Promise.all([readGolfPlayerProfiles(sb, { playerIds: rows.map((r) => r.player_id) }), loadTeamZone(sb, teamId, 'practice.scores')]);
  if (profiles.error) chLogServer('practice.scores', 'names', profiles.error, 'practice_plans');
  const names = new Map((profiles.data ?? []).map((p) => [p.id, [p.first_name, p.last_name].filter(Boolean).join(' ')]));
  return {
    format: parseScoreFormat((drill.data as { score_format: unknown }).score_format),
    results: rows.map((r) => ({ id: r.id, name: names.get(r.player_id) || 'Player', score: scoreText(r), when: formatWith(new Date(r.entered_at), { month: 'short', day: 'numeric', timeZone: zone }) })),
  };
}
