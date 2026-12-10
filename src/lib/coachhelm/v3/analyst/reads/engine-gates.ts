import 'server-only';
/**
 * CoachHelm reads: the switch the old engine reads (insights rebuild, stage 2).
 *
 * - `readsReplaceCards(teamId)`: for a team on reads (`coachhelm_reads_v1` and `COACHHELM_READS_TEAM_IDS`), today's ~21
 *   Tier-1 checks stop writing cards: the engine's philosophy gate holds every insight type back for that team. Rows
 *   already written stay. Every other team runs exactly as before.
 */
import { readsEnabled } from './flag';

export function readsReplaceCards(teamId: string | null | undefined, deps?: Parameters<typeof readsEnabled>[1]): boolean {
  try {
    return readsEnabled(teamId, deps);
  } catch {
    return false;
  }
}
