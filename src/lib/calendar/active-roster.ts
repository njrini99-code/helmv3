import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * The players still on a team (`golf_team_members.status = 'active'`), for the senders that turn
 * `golf_event_attendance` rows into recipients. An attendance row outlives the player's place on the roster, so a
 * player who left or was made inactive kept getting the team's event notices (calendar audit 2026-12-03, F6; 120 such
 * rows on staging). Returns null when the roster could not be read; the caller then keeps its recipients as they were
 * rather than telling no one.
 */
export async function activeRosterPlayerIds(
  client: SupabaseClient,
  teamId: string | null | undefined,
): Promise<Set<string> | null> {
  if (!teamId) return null;
  // One team's roster is far under PostgREST's 1,000-row page, so one read holds it all.
  const { data, error } = await client.from('golf_team_members').select('player_id').eq('team_id', teamId).eq('status', 'active');
  if (error) return null;
  return new Set(((data ?? []) as Array<{ player_id: string | null }>).map((r) => r.player_id).filter((id): id is string => Boolean(id)));
}

/** Keep the rows whose player is on the roster; with no roster (a failed read), keep them all. */
export function onRoster<T extends { player_id?: string | null }>(rows: T[], roster: Set<string> | null): T[] {
  if (!roster) return rows;
  return rows.filter((r) => (r.player_id ? roster.has(r.player_id) : false));
}
