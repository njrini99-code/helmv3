'use client';

import * as Sentry from '@sentry/nextjs';
import { redactEventPii } from '@/lib/observability/redact-pii';
import { REPORT_MAX, REPORT_TRAIL_MAX, reportMessage, reportSteps } from './report-problem-email';
import { readSignalTrail } from './signal';
import { pageForPath } from './signal-page';
import { routeForPath } from './signal-route';

/**
 * Report a problem (CH-1912): what the person says went wrong, sent to Sentry as user feedback with the screen they were
 * on and the last steps they took, for the errors telemetry can't see (a wrong number, a confusing screen, a tap that
 * "didn't work"). The sheet is shell/ReportProblem.tsx; it also emails the owners the same report (data/report-problem.ts),
 * and the two sends never wait on each other.
 *
 * Players may be minors, so nothing here names the person: no name, no email, no contact field. The text is their own,
 * with any email address in it masked as the app's Sentry events are (redact-pii.ts), and capped. The opaque user id the
 * app already sets on every Sentry event (use-auth.ts) is the only thing kept from the scope's user.
 *
 * Feedback is not an error event, so the app's `beforeSend` (instrumentation-client.ts) never sees it: the masking, the
 * address with its query dropped and the `ui` tag the Bridge's views search are all applied here instead, on a scope of
 * this send's own. Never throws: every way it can fail resolves `false`.
 */

// The limits and the masking are shared with the email the sheet also sends (lib/report-problem-email.ts).
export { REPORT_MAX, REPORT_TRAIL_MAX, reportMessage };
/** How long a send waits for Sentry to say it arrived before the sheet says it didn't. */
export const REPORT_TIMEOUT_MS = 12_000;

/** The steps that are sent: the last 12, each masked and cut short. */
export function reportTrail(steps: readonly string[] = readSignalTrail()): string[] {
  return reportSteps(steps);
}

export interface ReportPlace {
  role: 'coach' | 'player';
  pathname: string;
  search: string;
}

/** The tags a report carries: the UI, the role, the Bridge page and the screen (signal-page.ts, signal-route.ts). */
export function reportTags({ role, pathname, search }: ReportPlace): Record<string, string> {
  const tags: Record<string, string> = { ui: 'clubhouse', role, page: pageForPath(pathname, search, role), surface: 'shell.report' };
  const route = routeForPath(pathname, search);
  if (route) tags.route = route;
  return tags;
}

/** The scope's user, down to the opaque id: never a name, an email, a username or an address. */
function idOnly(user: unknown): { id: string } | undefined {
  const id = user && typeof user === 'object' ? (user as { id?: unknown }).id : undefined;
  return typeof id === 'string' || typeof id === 'number' ? { id: String(id) } : undefined;
}

/** What the scope's processor does to the feedback event before it leaves: the work `beforeSend` does for an error. */
export function scrubReportEvent<T extends Sentry.Event>(event: T): T {
  const user = idOnly(event.user);
  if (user) event.user = user;
  else delete event.user;
  if (event.request) {
    if (event.request.url) event.request.url = event.request.url.replace(/[?#].*$/, '');
    delete event.request.cookies;
    delete event.request.query_string;
  }
  const feedback = event.contexts?.feedback as { name?: unknown; contact_email?: unknown; url?: unknown } | undefined;
  if (feedback) {
    delete feedback.name;
    delete feedback.contact_email;
    if (typeof feedback.url === 'string') feedback.url = feedback.url.replace(/[?#].*$/, '');
  }
  return redactEventPii(event);
}

/**
 * Waits on a report's sends together: true as soon as one of them lands, false once all have failed or `timeoutMs` has
 * passed, whichever comes first. A send that throws counts as failed. Only the wait ends: a send still under way keeps
 * going, so a slow email can't hold the sheet past Sentry's answer or the clock.
 */
export function firstDelivered(sends: readonly Promise<boolean>[], timeoutMs = REPORT_TIMEOUT_MS): Promise<boolean> {
  if (sends.length === 0) return Promise.resolve(false);
  return new Promise<boolean>((resolve) => {
    let left = sends.length;
    const timer = setTimeout(() => resolve(false), timeoutMs);
    const settle = (ok: boolean) => {
      left -= 1;
      if (!ok && left > 0) return;
      clearTimeout(timer);
      resolve(ok);
    };
    for (const send of sends) send.then((ok) => settle(ok === true), () => settle(false));
  });
}

/**
 * Sends one report. Resolves true once Sentry has accepted it, false when it can't be sent (no Sentry here, the send
 * refused or not answered in REPORT_TIMEOUT_MS). Session replay, when it is recording, links itself (includeReplay).
 */
export async function sendProblemReport(text: string, place: ReportPlace, timeoutMs = REPORT_TIMEOUT_MS): Promise<boolean> {
  let finish: (ok: boolean) => void = () => undefined;
  try {
    const message = reportMessage(text);
    if (!message) return false;
    const client = Sentry.getClient();
    if (!client || typeof client.on !== 'function') return false;
    const tags = reportTags(place);
    const steps = reportTrail();
    let eventId: string | undefined;
    // The clock and the listener, set once the promise below exists; `finish` clears both.
    const wait: { timer?: ReturnType<typeof setTimeout>; stop?: () => void } = {};
    // Listening before the send, so an answer that comes back at once is not missed.
    const arrived = new Promise<boolean>((resolve) => {
      let done = false;
      finish = (ok) => {
        if (done) return;
        done = true;
        clearTimeout(wait.timer);
        try {
          wait.stop?.();
        } catch {
          // Nothing to stop.
        }
        resolve(ok);
      };
    });
    wait.timer = setTimeout(() => finish(false), timeoutMs);
    wait.stop = client.on('afterSendEvent', (event, response) => {
      if (!eventId || event.event_id !== eventId) return;
      const status = (response as { statusCode?: number } | undefined)?.statusCode;
      finish(typeof status === 'number' && status >= 200 && status < 300);
    });
    Sentry.withScope((scope) => {
      // Only this send: the shell's own scope keeps its tags and user as they were.
      scope.setContext('clubhouse_trail', { steps, count: steps.length });
      scope.addEventProcessor((event) => (event.type === 'feedback' ? scrubReportEvent(event) : event));
      eventId = Sentry.captureFeedback({ message, source: 'api', url: place.pathname, tags }, { includeReplay: true }, scope);
    });
    if (!eventId) finish(false);
    return await arrived;
  } catch {
    // The listener and the timer go with it: nothing is left waiting.
    finish(false);
    return false;
  }
}
