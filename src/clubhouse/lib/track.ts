'use client';

import * as Sentry from '@sentry/nextjs';
import { logError } from '@/lib/error-logging';
import { describeError } from '@/lib/utils/describe-error';
import { currentReportSignal, noteSignalTrail } from './signal';

/**
 * Clubhouse error tracking, client side. Everything funnels into the existing
 * logError pipeline (Sentry + error_logs + Bridge dedupe) with two tags on
 * every event:
 *   ui=clubhouse        - split Clubhouse from Fairway in Sentry
 *   surface=<screen.section>  - which part of which screen, for example home.leaderboard
 * Server-side reads use chLogServer in ./track-server.
 *
 * What the coach never sees is watched app-wide (src/instrumentation-client.ts), and Clubhouse inherits it: Sentry
 * Replay flags rage clicks (CH-1951), dead clicks (CH-1952) and slow clicks (CH-1953) in the sessions it records, and
 * browser tracing reports INP, CLS and LCP (CH-1954).
 */
export type ChSeverity = 'low' | 'medium' | 'high';

export function chReport(
  error: unknown,
  ctx: { surface: string; action?: string; severity?: ChSeverity; extra?: Record<string, unknown> },
): void {
  // A supabase-js `{ error }` is a plain object: String() of it is "[object Object]" (Bridge f7e01ba3), so keep its code and message.
  const err = error instanceof Error ? error : new Error(describeError(error));
  // Inside reportingSignal, the row carries the signal it reports, so the Bridge stamps it rather than writing another.
  const signal = currentReportSignal();
  const context = { ui: 'clubhouse', surface: ctx.surface, component: `clubhouse.${ctx.surface}`, action: ctx.action, ...ctx.extra };
  logError(err, signal ? { ...context, chSignal: signal } : context, ctx.severity ?? 'medium');
}

/** A breadcrumb for user intent, so an error's Sentry trail shows what the coach did first. */
export function chTrail(message: string, data?: Record<string, string | number | boolean>): void {
  Sentry.addBreadcrumb({ category: 'clubhouse', message, data, level: 'info' });
  // The same step goes on the Bridge's failure trail (signal.ts), which keeps the last 12.
  noteSignalTrail(message);
}

/** Tag the whole session once the Clubhouse shell mounts. */
export function chTagSession(): void {
  Sentry.setTag('ui', 'clubhouse');
}
