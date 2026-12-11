'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { describeError } from '@/lib/utils/describe-error';
import { logError } from '@/lib/error-logging';
import { isTransientNetworkErrorMessage } from '@/lib/transient-network-error';

/**
 * `public.heartbeat()` writes `users.last_seen` unconditionally, and the coach
 * roster calls a player online when last_seen is under 5 minutes old
 * (`isUserOnline`, roster-helpers.ts). 4 minutes keeps that dot honest while
 * cutting the write rate 4x vs the old 60s cadence (owner-approved 2026-09-23).
 */
export const HEARTBEAT_INTERVAL = 4 * 60_000;
/**
 * Minimum gap between two heartbeats from this browser, across remounts and
 * full reloads (persisted per user in localStorage). Slightly under the
 * interval so a scheduled tick is never skipped for being a few seconds early.
 */
export const HEARTBEAT_MIN_GAP = 3.5 * 60_000;
const INITIAL_HEARTBEAT_DELAY = 5000;
const LAST_SENT_KEY_PREFIX = 'helm:presence:lastSent:';

function readLastSent(userId: string): number {
  try {
    const raw = window.localStorage.getItem(LAST_SENT_KEY_PREFIX + userId);
    const n = raw ? Number(raw) : 0;
    return Number.isFinite(n) ? n : 0;
  } catch {
    return 0;
  }
}

function writeLastSent(userId: string, at: number): void {
  try {
    window.localStorage.setItem(LAST_SENT_KEY_PREFIX + userId, String(at));
  } catch {
    // Private mode / blocked storage: the in-memory interval still bounds us.
  }
}

/** Run `cb` once the main thread is idle (bounded), or immediately without the API. */
function whenIdle(cb: () => void): () => void {
  const win = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    cancelIdleCallback?: (id: number) => void;
  };
  if (typeof win.requestIdleCallback === 'function') {
    const id = win.requestIdleCallback(cb, { timeout: 5_000 });
    return () => win.cancelIdleCallback?.(id);
  }
  // No idle API (Safari < 16.4 / jsdom): the fixed INITIAL_HEARTBEAT_DELAY
  // already moved us past first paint, so run now.
  cb();
  return () => {};
}

/**
 * Supabase's browser client can surface its internal request deadline as a
 * resolved RPC error. Chrome words it `TimeoutError: signal timed out`;
 * WebKit (Safari, and the iOS app's WKWebView) words the same aborted fetch
 * `AbortError: Fetch is aborted` with the hint `Request was aborted (timeout
 * or manual cancellation)` (Bridge d07955ca / c6a3835e, 2026-09-27). Presence
 * is best effort, so neither is an auth failure nor a round-save failure.
 */
const PRESENCE_HEARTBEAT_ABORT_PATTERNS: readonly RegExp[] = [
  /timeouterror:\s*signal timed out/i,
  /aborterror:\s*fetch is aborted/i,
  /request was aborted \(timeout or manual cancellation\)/i,
];

function isPresenceHeartbeatTimeout(error: unknown): boolean {
  const text = describeError(error);
  return PRESENCE_HEARTBEAT_ABORT_PATTERNS.some((pattern) => pattern.test(text));
}

/**
 * Hook to track user online presence
 * Sends periodic heartbeats to update last_seen timestamp
 */
export function usePresence() {
  // The lazy initializer creates exactly one browser client for this hook
  // instance. Calling createClient() directly during render would create a new
  // client on every render and repeatedly restart this effect.
  const [supabase] = useState(() => createClient());

  useEffect(() => {
    let active = true;
    let authenticatedUserId: string | null = null;
    let authRevision = 0;
    let initialTimeout: ReturnType<typeof setTimeout> | null = null;
    let interval: ReturnType<typeof setInterval> | null = null;
    let heartbeatInFlight = false;
    let cancelIdle: (() => void) | null = null;

    const stopTimers = () => {
      if (initialTimeout) {
        clearTimeout(initialTimeout);
        initialTimeout = null;
      }
      if (cancelIdle) {
        cancelIdle();
        cancelIdle = null;
      }
      if (interval) {
        clearInterval(interval);
        interval = null;
      }
    };

    const sendHeartbeat = async () => {
      const userId = authenticatedUserId;
      // A visibility return can coincide with the scheduled interval. Avoid
      // issuing two background writes for the same presence tick.
      if (!active || !userId || heartbeatInFlight) return;
      // Presence means "using the app now" — a hidden tab does not write.
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      // At most one heartbeat per HEARTBEAT_MIN_GAP per user in this browser,
      // including across shell remounts and full page reloads.
      if (Date.now() - readLastSent(userId) < HEARTBEAT_MIN_GAP) return;
      heartbeatInFlight = true;
      writeLastSent(userId, Date.now());

      try {
        // Take the session immediately BEFORE the call, not just once when the
        // timers started.
        //
        // `startTimers` confirms the user with `getUser()` and then fires every
        // 60 seconds for as long as the page lives. The access token can expire
        // inside any one of those gaps — reliably so on iOS WKWebView, where a
        // backgrounded tab misses the auto-refresh window and comes back with a
        // dead JWT. PostgREST then evaluates the call as `anon`, and
        // `public.heartbeat()` grants EXECUTE to `authenticated` and
        // `service_role` only, so it comes back `42501 permission denied for
        // function heartbeat`.
        //
        // That is not a grant to widen: `heartbeat` is SECURITY DEFINER and
        // writing presence for an unauthenticated caller is exactly what the
        // missing grant is preventing (`.claude/rules/shipping.md` — never
        // grant `anon` EXECUTE on a SECURITY DEFINER function). The call simply
        // should not be made without a live token.
        //
        // `getSession()` reads local state and refreshes an expired token
        // rather than round-tripping Auth every minute, so this is cheap and
        // also repairs the common case instead of only detecting it. The error
        // branch below stays as the backstop for a token that dies between
        // this check and the RPC.
        //
        // Measured 2026-08-27: 10 occurrences across the two round pages in
        // 72h, still firing. Handled correctly by this hook — it stops the
        // timers — but `@supabase/supabase-js/tracing` reports the failed RPC
        // to Sentry independently of our handling, so a silently-correct
        // recovery still surfaced as a production error.
        const {
          data: { session },
          error: sessionError,
        } = await supabase.auth.getSession();
        if (!active || authenticatedUserId !== userId) return;
        if (sessionError || !session?.access_token || session.user?.id !== userId) {
          console.debug('[Presence] Skipping heartbeat — no live session for this user.');
          authenticatedUserId = null;
          stopTimers();
          return;
        }

        const { error } = await supabase.rpc('heartbeat');
        if (!error) return;

        console.debug('[Presence] Heartbeat failed:', describeError(error));

        // The Supabase client request budget expired before it obtained a
        // response. Do not turn a best-effort presence refresh into a Bridge
        // error: it carries no round mutation and the next interval retries.
        if (isPresenceHeartbeatTimeout(error)) return;

        // The request never reached the server (Safari `TypeError: Load
        // failed`, Chrome `Failed to fetch`): the user's connection, not the
        // app. Same reasoning as the deadline above; the next tick retries,
        // and the session is untouched so there is nothing to re-check
        // (Bridge a64ca4d5, 2026-10-24 and 2026-12-10).
        if (isTransientNetworkErrorMessage(describeError(error))) return;

        // PostgREST returns failures as VALUES, so nothing here ever threw and
        // nothing ever entered the Bridge pipeline: 15 Sentry events in 7d for
        // `permission denied for function heartbeat` (2026-08-26..28, Chrome
        // and WKWebView on /golf/dashboard/rounds/*), every one reported by the
        // Supabase driver's own auto-instrumentation and ZERO admin_events
        // rows. Route the value through the client logger so it reaches
        // /api/log-error with a feature key. Grants were verified against
        // production 2026-09-01 — `heartbeat()` is SECURITY DEFINER with
        // EXECUTE for `authenticated` and `service_role` only, which is
        // correct — so a 42501 here is a session-validity fault (the JWT
        // expired between the getSession() check above and the call), which
        // is why it is tagged to the auth feature rather than to whatever
        // page happened to be open. 'low': the hook recovers by itself.
        // logError de-duplicates per tab, so this cannot flood.
        logError(
          new Error(`Presence heartbeat RPC failed: ${describeError(error)}`),
          {
            component: 'usePresence',
            action: 'presence.heartbeat',
            feature: 'auth_onboarding',
            featureArea: 'presence',
            sport: 'shared',
            errorCode: (error as { code?: string | null }).code ?? null,
          },
          'low',
        );

        // Supabase RPC failures resolve through `error` rather than throwing.
        // Re-check auth so an expired/signed-out session cannot keep emitting
        // anonymous heartbeat attempts. A transport failure leaves the current
        // authenticated state intact and the next scheduled tick may retry.
        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();
        if (
          active &&
          authenticatedUserId === userId &&
          !authError &&
          (!user || user.id !== userId)
        ) {
          authenticatedUserId = null;
          stopTimers();
        }
      } catch (error) {
        // Silently fail - presence is non-critical
        console.debug('[Presence] Heartbeat failed:', describeError(error));
      } finally {
        heartbeatInFlight = false;
      }
    };

    const startTimers = (userId: string) => {
      if (!active || (authenticatedUserId === userId && (initialTimeout || interval))) {
        return;
      }
      stopTimers();
      authenticatedUserId = userId;

      // PERF: Defer the initial heartbeat so it does not compete with critical
      // dashboard data fetching during page load — a fixed delay, then the
      // next idle period (bounded).
      initialTimeout = setTimeout(() => {
        initialTimeout = null;
        cancelIdle = whenIdle(() => {
          cancelIdle = null;
          void sendHeartbeat();
        });
      }, INITIAL_HEARTBEAT_DELAY);
      interval = setInterval(() => {
        void sendHeartbeat();
      }, HEARTBEAT_INTERVAL);
    };

    const stopPresence = () => {
      authenticatedUserId = null;
      stopTimers();
    };

    const confirmAuthenticatedUser = (expectedUserId: string, revision: number) => {
      void supabase.auth.getUser().then(({ data: { user }, error }) => {
        if (!active || authRevision !== revision) return;
        if (error || !user || user.id !== expectedUserId) {
          stopPresence();
          return;
        }
        startTimers(user.id);
      }).catch((error: unknown) => {
        // Auth lookup failure is non-critical, but it must never fall through
        // to scheduling an anonymous heartbeat.
        console.debug('[Presence] Auth check failed:', describeError(error));
        if (active && authRevision === revision) stopPresence();
      });
    };

    // Also send heartbeat on visibility change (when user returns to tab)
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && authenticatedUserId) {
        void sendHeartbeat();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    // Subscribe before the initial auth lookup so a sign-out that happens
    // while getUser() is in flight wins over that stale response.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      authRevision += 1;
      if (session?.user) {
        // Session events can originate from locally cached state. Verify the
        // JWT with Auth before allowing even the first heartbeat.
        confirmAuthenticatedUser(session.user.id, authRevision);
      } else {
        stopPresence();
      }
    });

    const initialAuthRevision = authRevision;
    void supabase.auth.getUser().then(({ data: { user }, error }) => {
      if (!active || authRevision !== initialAuthRevision) return;
      if (error || !user) {
        stopPresence();
        return;
      }
      startTimers(user.id);
    }).catch((error: unknown) => {
      console.debug('[Presence] Auth check failed:', describeError(error));
      if (active && authRevision === initialAuthRevision) stopPresence();
    });

    return () => {
      active = false;
      stopPresence();
      subscription.unsubscribe();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [supabase]);
}

/**
 * Check if a user is considered online
 * @param lastSeen - The user's last_seen timestamp
 * @param thresholdMinutes - How many minutes of inactivity before considered offline (default: 5)
 */
export function isUserOnline(lastSeen: string | null, thresholdMinutes: number = 5): boolean {
  if (!lastSeen) return false;

  const lastSeenDate = new Date(lastSeen);
  const now = new Date();
  const diffMinutes = (now.getTime() - lastSeenDate.getTime()) / (1000 * 60);

  return diffMinutes < thresholdMinutes;
}
