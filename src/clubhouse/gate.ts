import 'server-only';
import * as Sentry from '@sentry/nextjs';

/**
 * Tag the request's server events `ui=clubhouse`, the tag the browser sets for the whole session (`chTagSession`,
 * lib/track.ts). Clubhouse is the only coach and player UI (Fairway retired, owner 2026-11-14); the tag stays because
 * the monitoring queries in docs/clubhouse/STATUS.md filter on it. The isolation scope is the request's on the server,
 * so the tag covers every event the request sends after it and no other request. Telemetry never decides the screen:
 * a failure here is ignored.
 */
export function tagClubhouseRequest(): void {
  try {
    Sentry.getIsolationScope().setTag('ui', 'clubhouse');
  } catch {
    /* best effort */
  }
}

/**
 * Whether the dashboard role is one Clubhouse draws: a coach or a player. Every dashboard role is one of the two
 * (the dashboard layout sends anyone else to onboarding or the admin dashboard), so this answers no only for a missing
 * or unknown role. A yes also tags the request's server events `ui=clubhouse` (above).
 */
export async function isClubhouseFor(role: 'coach' | 'player' | null | undefined): Promise<boolean> {
  if (!(role === 'coach' || role === 'player')) return false;
  tagClubhouseRequest();
  return true;
}
