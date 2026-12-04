'use client';

import { useEffect, useRef } from 'react';
import type { ChHomeClock } from '../../data/home';
import { useRefresh } from '../../lib/use-refresh';
import { isoDay } from '../../lib/dates';

/** YYYY-MM-DD for an instant in a zone (the loader's `ymd`). */
export function dayIn(now: Date, tz: string): string {
  return isoDay(now, tz);
}

/** The device's zone: the fallback when the page carries no team clock (fixtures, previews). */
export function deviceZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    // An engine without Intl zones: UTC.
    return 'UTC';
  }
}

/** Milliseconds from `now` to the next midnight in `tz`. On a daylight-saving day it can be an hour out; the check it schedules reads the real date, and schedules again if the day has not turned. */
export function msToNextMidnight(now: Date, tz: string): number {
  const p: Record<string, string> = {};
  for (const x of new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(now)) p[x.type] = x.value;
  const elapsed = ((Number(p.hour) * 60 + Number(p.minute)) * 60 + Number(p.second)) * 1000 + now.getMilliseconds();
  return Math.max(1000, 86_400_000 - elapsed);
}

/**
 * HOME-4 (owner pick A, 3 Dec 2026; the threshold is the owner's call): Home back in view after at least this long hidden
 * (the app in the background, another tab) reads itself again once, in place. A quick app switch never does.
 */
export const HOME_STALE_AFTER_MS = 10 * 60_000;

/** Two asks this close together are one: a return after an event ended asks once, not twice (HOME-3 and HOME-4). */
const REFRESH_GUARD_MS = 5_000;
let lastHomeRefresh = Number.NEGATIVE_INFINITY;

/**
 * Every automatic Home refresh goes this way, so they never stack: `soft` asks (a long absence, an ended event) are
 * skipped when Home has just read itself; the day's turn always reads (it has its own retries) and is noted too.
 */
function homeRefresh(refresh: () => void, soft = true): boolean {
  const at = Date.now();
  if (soft && at - lastHomeRefresh < REFRESH_GUARD_MS) return false;
  lastHomeRefresh = at;
  refresh();
  return true;
}

/** Tests: forget the last automatic refresh. */
export function resetHomeRefreshGuard(): void {
  lastHomeRefresh = Number.NEGATIVE_INFINITY;
}

/** A check just after midnight, so a device clock a moment ahead of the server's does not read the old day again. */
const AFTER_MIDNIGHT_MS = 5_000;
/** When a refresh still carries the old day (the server's clock a little behind), ask again after this long, a few times at most. */
const RETRY_MS = 60_000;
const MAX_TRIES = 3;

/**
 * `staleAfterMs` (Home only, HOME-4: `HOME_STALE_AFTER_MS`): back in view after at least this long hidden, the page reads
 * itself again once (`router.refresh`; the page on screen stays until the new one lands, with no spinner). Offline it
 * does nothing (10704). Without it (Roster, Classes) only the day's turn reads again.
 *
 * Home's "today" (the date line, the greeting, the week strip's today, Today's rows, the day card, "Tomorrow") is read on
 * the server, on the team's clock. A page left open past midnight kept the day it loaded. This compares the team-local
 * date now with the date the page was read on, in the same zone (the team's; the device's only when the page carries no
 * clock), and when the day has turned it reads the page again (`router.refresh`): at the team's next midnight, and when
 * the page comes back into view (visibilitychange, focus, pageshow), since a phone suspends timers in the background.
 * A frozen clock (preview, tests) never rolls.
 */
export function useHomeDayRollover(clock: ChHomeClock | undefined, frozen: boolean, opts: { staleAfterMs?: number } = {}): void {
  const staleAfterMs = opts.staleAfterMs;
  const { refresh } = useRefresh();
  const refreshRef = useRef(refresh);
  useEffect(() => {
    refreshRef.current = refresh;
  });
  const tz = clock?.tz;
  const loadedDay = clock?.day;

  useEffect(() => {
    if (frozen) return;
    const zone = tz ?? deviceZone();
    let baseline = loadedDay ?? dayIn(new Date(), zone);
    let tries = 0;
    let midnight: number | undefined;
    let retry: number | undefined;

    // Whether the day had turned (asked for again, or already being asked for): a return then needs no second read.
    const check = (): boolean => {
      if (retry !== undefined) return true;
      if (tries >= MAX_TRIES) return false;
      const day = dayIn(new Date(), zone);
      if (day <= baseline) return false;
      tries += 1;
      homeRefresh(refreshRef.current, false);
      // Without a team clock the refreshed page carries none either: trust the refresh for the new day.
      if (!loadedDay) {
        baseline = day;
        return true;
      }
      // With one, the refreshed page brings its own day and this effect starts again; if it still carries the old day, ask again.
      retry = window.setTimeout(() => {
        retry = undefined;
        check();
      }, RETRY_MS);
      return true;
    };
    const schedule = () => {
      midnight = window.setTimeout(() => {
        check();
        schedule();
      }, msToNextMidnight(new Date(), zone) + AFTER_MIDNIGHT_MS);
    };
    // HOME-4: when the page went out of view, so a return can tell a long absence from a quick app switch.
    let hiddenAt: number | null = document.visibilityState === 'hidden' ? Date.now() : null;
    const onVisible = () => {
      if (document.visibilityState !== 'visible') {
        hiddenAt ??= Date.now();
        return;
      }
      const away = hiddenAt == null ? 0 : Date.now() - hiddenAt;
      hiddenAt = null;
      if (check()) return;
      if (staleAfterMs != null && away >= staleAfterMs && navigator.onLine !== false) homeRefresh(refreshRef.current);
    };
    const onFocus = () => void check();

    // A page restored from the back-forward cache, or read just before midnight, can already be a day behind.
    check();
    schedule();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onFocus);
    window.addEventListener('pageshow', onFocus);
    return () => {
      window.clearTimeout(midnight);
      window.clearTimeout(retry);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('pageshow', onFocus);
    };
  }, [tz, loadedDay, frozen, staleAfterMs]);
}

/**
 * HOME-3: Up next's event has ended and nothing else is left today on the page (`liveNext`'s `ask`): the page asks the
 * server once what comes next (tomorrow, a trip, or nothing else this week). Once for each event that ends; never for a
 * frozen clock (preview, tests); never offline; and not again when Home has just read itself (a return after the event
 * ended asks once).
 */
export function useHomeNextEnded(endedId: string | null, frozen: boolean): void {
  const { refresh } = useRefresh();
  const refreshRef = useRef(refresh);
  useEffect(() => {
    refreshRef.current = refresh;
  });
  const asked = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (frozen || !endedId || asked.current.has(endedId)) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    asked.current.add(endedId);
    homeRefresh(refreshRef.current);
  }, [endedId, frozen]);
}
