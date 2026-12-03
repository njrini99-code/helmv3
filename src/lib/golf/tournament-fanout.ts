import 'server-only';
import { recordInAppNotification } from '@/lib/notifications/in-app';
import { sendBulkPushNotification } from '@/lib/notifications/push';
import { logServerError } from '@/lib/server-error-logger';

/**
 * P016 Tournaments: tells the travelling squad that the lineup was published or changed (audit 2026-12-01 bug 4, T3).
 * Bell and push, the practice-plan fan-out's pattern (`practice-fanout.ts`). The words name the event only, never another
 * player (players may be minors). A failure is logged and never undoes the publish; `after()` doesn't retry.
 */
export async function fanOutTournamentLineup(tournamentId: string, userIds: readonly string[], eventName: string, first: boolean): Promise<void> {
  const ids = [...new Set(userIds.filter(Boolean))];
  if (!ids.length) return;
  const url = '/golf/dashboard/tournaments';
  const title = first ? `Lineup posted: ${eventName}` : `Lineup changed: ${eventName}`;
  const body = first ? 'Open Tournaments to see your spot.' : 'Your coach changed the lineup. Open Tournaments to see your spot.';
  try {
    await recordInAppNotification({ userIds: ids, type: 'event_reminder', title, body, actionUrl: url, data: { kind: 'tournament_lineup', tournament_id: tournamentId, action: first ? 'published' : 'updated' }, context: 'tournament_lineup' });
    const { failed } = await sendBulkPushNotification('tournament_lineup', ids, { title, body, url });
    if (failed) await logServerError(`tournament lineup push: ${failed} failed`, { action: 'tournaments.fanout', featureArea: 'calendar_events' }, 'warning');
  } catch (err) {
    await logServerError(`tournament lineup fan-out failed: ${err instanceof Error ? err.message : 'unknown'}`, { action: 'tournaments.fanout', featureArea: 'calendar_events' }, 'warning');
  }
}
