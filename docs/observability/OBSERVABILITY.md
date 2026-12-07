# Observability convention — how application code emits

**Scope, narrowed 2026-08-30.** This document owns **emission**: the API, the
convention, and the examples for getting an error out of Helm code. It does not
define what each surface *knows*, and the table below describes the intended
path for errors that reach `logServerError` — not every failure in production.

**What each surface actually knows, and which one is authoritative for a given
class of error, is `docs/observability/OBSERVABILITY_AUTHORITY.md`.** Read it before
concluding anything from a count. Measured 2026-08-30: `admin_events` reported
zero error-or-worse rows over 48 hours while Sentry held twelve unresolved
issues, and both were correct — unhandled framework and platform errors never
pass through `logServerError` at all, which `src/instrumentation.ts` documents
as intended.

**Last updated:** 2026-04-21 (Team F, Phase 1); scope corrected 2026-08-30.

## TL;DR — where errors go *when code calls `logServerError`*

| Surface | Where to see it | How to send to it |
|---|---|---|
| **Server actions** (`src/app/**/actions/*.ts`) | Sentry → Issues (tag: `scope=actions.<file>.<fn>`) + admin_events table | `await logServerError(message, { action, metadata })` |
| **Route handlers** (`src/app/api/**/route.ts`) | Same as above | Same as above |
| **Server components** (`page.tsx` fetching data) | Same as above | Same as above |
| **Client components** (`'use client'`) | Sentry → Browser Issues + Datadog RUM | `useEffect` error boundary; last resort `console.error` only |
| **Client-side actions (mutations triggered from browser)** | Still land in Sentry (server action runs server-side) | Same as server actions |
| **Background jobs** (Vercel cron) | Same as server actions | Same as server actions |

## The rule

**Never `console.error` a handled server-side error.** If you catch it and
return a structured response, you're telling the user "we handled it" —
but the incident still needs to reach the on-call page. That means
Sentry. `console.error` silently dumps to Vercel Function logs which
nobody watches.

```typescript
// WRONG — invisible to on-call
try { ... } catch (e) {
  console.error('failed to do thing:', e);
  return { error: 'failed' };
}

// RIGHT — page-able
import { logServerError } from '@/lib/server-error-logger';

try { ... } catch (e) {
  await logServerError(
    `[actionName] failed: ${e instanceof Error ? e.message : String(e)}`,
    { action: 'feature.actionName', userId, metadata: { extra: 'context' } },
  );
  return { error: 'failed' };
}
```

## `logServerError` API

```typescript
logServerError(
  message: string,
  context: {
    action: string;        // REQUIRED. Format: 'file.functionName'.
    featureArea?: string;  // e.g. 'coachhelm', 'rounds', 'messages'
    userId?: string | null;
    userEmail?: string | null;
    errorCode?: string;    // e.g. Postgres error code '23505'
    statusCode?: number;
    metadata?: Record<string, unknown>;  // Anything else
    tags?: Record<string, string | number | boolean | null | undefined>;
    fingerprint?: string[]; // Override Sentry grouping
  },
  severity?: 'warning' | 'error' | 'critical', // defaults to 'error'
): Promise<void>
```

Writes to:
1. `Sentry.captureException` (Issues page, Slack, pager) — tagged with
   `action`, `error_source`, `feature_area`, and user context.
2. `error_logs` table (admin dashboard "Errors" tab).
3. `admin_events` table (admin dashboard "Events" stream).

## Non-async contexts

`logServerError` is async and swallows its own errors, so it cannot break a
caller. But **do not `void` it on an error path that then returns or throws.**
On Vercel a promise nobody awaited and nobody registered with the platform is
dropped the moment the response is sent — the Sentry capture lands (its SDK
flushes through the platform), the Bridge row does not. Measured 2026-09-01:
6 process-level rejections in Sentry, 0 `admin_events` rows for `process.*`
in 60 days.

Use `scheduleBridgeWrite` from `@/lib/admin/schedule-bridge-write`:

```ts
await scheduleBridgeWrite(() => logServerError('…', { action: '…' }));
throw err; // or return
```

Inside a request scope (server action, route handler, server component) it
hands the write to Next's `after()` — zero latency on the error path, and the
function stays alive until it completes. Anywhere `after()` throws (unit
tests, module init, inside `unstable_cache`, a prerender) it AWAITS the write
under a bounded timeout instead. It never rejects, and it re-enters the
caller's correlation scope so `requestId` survives the deferral.

Process-level handlers (`unhandledRejection`, `uncaughtException`) have no
request scope; `src/lib/observability/register-process-error-handlers.ts`
awaits the write under `BRIDGE_PROCESS_WRITE_TIMEOUT_MS` and registers it with
the Vercel request context's `waitUntil` when one exists.

## Client-side errors

Client components can't import `server-only` modules. Use the existing
`src/lib/error-logging.ts` `logError` helper or Sentry's
`@sentry/nextjs` `captureException` directly. For error boundaries, let
the existing `global-error.tsx` and per-route `error.tsx` components
handle it — they're already wired to Sentry.

### Readable crash traces in the Bridge

A browser crash is written to the Bridge (`admin_events.stack_trace`) from the phone, with the stack the browser
printed: frames in minified chunks. Sentry applies the source maps the Vercel build uploads when it ingests the event,
so the readable trace is Sentry's. `logError` keeps Sentry's event id in the row's context (`sentryEventId`, as the
SDK-capture copies already did), and `fetchFingerprintDetail` replaces a minified stack with the source-mapped one read
back by that id (`src/lib/admin/sentry-stack.ts`: the newest five rows of a page, an hour's cache, a 4 s timeout,
read-only). Rows written before this change, a row with no id, a missing Sentry credential or a Sentry that does not
answer keep the stored stack. Needs `SENTRY_READ_TOKEN` or `SENTRY_AUTH_TOKEN` with `event:read`, `SENTRY_ORG` and
`SENTRY_PROJECT` (Production).

## Verifying an error shows up in Sentry

1. In a preview deploy, throw a deliberate error in a server action.
2. Hit the action from the UI.
3. Within 60s, the error should appear in Sentry → Issues with:
   - `scope: actions.<file>.<fn>` tag
   - User context (if `userId` was passed)
   - Stack trace pointing at the right line
4. Remove the deliberate throw and redeploy.

If it doesn't show up:
- Confirm `NEXT_PUBLIC_SENTRY_DSN` is set in Vercel for the env
- Check `instrumentation.ts` for runtime filters (NEXT_NOT_FOUND /
  NEXT_REDIRECT are suppressed on purpose)
- Check the Sentry org/project env vars in `next.config.mjs`
