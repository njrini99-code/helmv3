import 'server-only';
import type { GolfSessionProfile } from '@/lib/auth/session';
import { pickGolfDashboardRole } from '@/lib/auth/golf-dashboard-role';
import { getActivePlayerTeamMembership, resolveCoachActiveTeamForRequest } from '@/lib/golf/dashboard-request-cache';
import { createAdminClient } from '@/lib/supabase/admin';
import { chLogServer } from '../lib/track-server';

/**
 * The team a Clubhouse route works in, from the same request-scoped
 * resolvers the dashboard layout already used (so this is a cache hit). The
 * role is the dashboard layout's (golf-dashboard-role.ts), not "has a coach
 * row": a user whose player profile is the onboarded one works in their
 * player team even when an unfinished coach profile exists.
 */
export async function resolveClubhouseTeam(
  session: GolfSessionProfile,
): Promise<{ role: 'coach'; teamId: string; coachId: string } | { role: 'player'; teamId: string; playerId: string } | null> {
  const role = pickGolfDashboardRole(session);
  if (role === 'coach' && session.coach) {
    const team = await resolveCoachActiveTeamForRequest(session.coach.organization_id ?? null, session.coach.id);
    // A read that failed is never "not on a team yet" and never a guessed team: the route error view retries.
    if (team.status === 'failed') {
      chLogServer('route', 'coachTeam', new Error('team resolution read failed'), 'teams');
      throw new Error('Clubhouse: the coach team resolution read failed');
    }
    return team.status === 'ok' ? { role: 'coach', teamId: team.teamId, coachId: session.coach.id } : null;
  }
  if (role === 'player' && session.player) {
    const { data, error } = await getActivePlayerTeamMembership(session.player.id);
    if (error) {
      // A failed read is never "no team": the route error view offers a retry instead.
      chLogServer('route', 'playerTeam', error, 'teams');
      throw new Error('Clubhouse: the player team membership read failed');
    }
    const teamId = (data as { team_id?: string } | null)?.team_id;
    return teamId ? { role: 'player', teamId, playerId: session.player.id } : null;
  }
  return null;
}

/**
 * S6 (stats audit 2026-12-02): the team an INACTIVE player's own Stats page reads, when `resolveClubhouseTeam` found no active one.
 * The player keeps their own stats; nothing else of the team opens for them. The id is the session's player, never the address's.
 * Read on the service-role client because RLS shows a player only their active memberships (`get_current_player_team_ids`); the
 * filter is the session's own player id and an inactive status, so it reads nothing anyone else could not already see of them.
 * Null with no session player or no inactive membership; a failed read throws, as `resolveClubhouseTeam` does, so the route's error
 * view retries instead of saying "no team".
 */
export async function resolveOwnStatsTeam(session: GolfSessionProfile): Promise<{ teamId: string; playerId: string } | null> {
  if (!session.player) return null;
  const { data, error } = await createAdminClient()
    .from('golf_team_members')
    .select('team_id')
    .eq('player_id', session.player.id)
    .eq('status', 'inactive')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    chLogServer('route', 'playerInactiveTeam', error, 'teams');
    throw new Error('Clubhouse: the player inactive membership read failed');
  }
  const teamId = (data as { team_id?: string } | null)?.team_id;
  return teamId ? { teamId, playerId: session.player.id } : null;
}
