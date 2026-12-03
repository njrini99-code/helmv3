import 'server-only';
import type { createClient } from '@/lib/supabase/server';
import { keepActivePlayers, type PlanBodyV2 } from '@/lib/coachhelm/v3/practice-plan/model';
import { practiceTables } from '@/lib/golf/practice-db';
import { logServerError, logServerEvent } from '@/lib/server-error-logger';

type Sb = Awaited<ReturnType<typeof createClient>>;

/** The ids of a team's active members: the set `golf_practice_plan_check_body` holds a plan's players to. null when the read failed. */
export async function activeMemberIds(sb: Sb, teamId: string): Promise<Set<string> | null> {
  const { data, error } = await sb.from('golf_team_members').select('player_id').eq('team_id', teamId).eq('status', 'active');
  if (error) return null;
  return new Set((data ?? []).map((m) => m.player_id).filter((id): id is string => !!id));
}

/**
 * The body a save sends, with players who left the team taken off (audit 1 Dec 2026, P1: one departed player made every save
 * and publish fail). The team comes from the plan, or from the practice for a first save. A read that fails leaves the body as
 * it was: the save then answers as it always did, and nothing is guessed. Counts only are logged: players may be minors.
 */
export async function withActiveRoster(sb: Sb, where: { planId?: string | null; eventId?: string | null }, body: PlanBodyV2, action: string): Promise<PlanBodyV2> {
  let teamId: string | null = null;
  if (where.planId) {
    const { data, error } = await practiceTables(sb).from('golf_practice_plans').select('team_id').eq('id', where.planId).maybeSingle();
    if (error) {
      await logServerError(`${action}: plan team read failed: ${error.message}`, { action, featureArea: 'practice' }, 'warning');
      return body;
    }
    teamId = (data as { team_id?: string } | null)?.team_id ?? null;
  } else if (where.eventId) {
    const { data, error } = await sb.from('golf_events').select('team_id').eq('id', where.eventId).maybeSingle();
    if (error) {
      await logServerError(`${action}: practice team read failed: ${error.message}`, { action, featureArea: 'practice' }, 'warning');
      return body;
    }
    teamId = data?.team_id ?? null;
  }
  if (!teamId) return body;
  const active = await activeMemberIds(sb, teamId);
  if (!active) {
    await logServerError(`${action}: active roster read failed`, { action, featureArea: 'practice' }, 'warning');
    return body;
  }
  const kept = keepActivePlayers(body, active);
  if (kept.dropped) await logServerEvent(`${action}: took ${kept.dropped} departed player(s) off the plan`, { action, featureArea: 'practice' });
  return kept.body;
}
