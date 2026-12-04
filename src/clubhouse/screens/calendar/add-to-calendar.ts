'use client';

import { useEffect, useState } from 'react';
import { getCalendarFeeds } from '@/app/golf/actions/calendar-feeds';
import { isNativeApp } from '@/lib/utils/capacitor';
import { chReport } from '../../lib/track';
import type { ChCalEvent } from './model';

/**
 * Handing events to the person's own calendar app (owner picks NA-5 and NA-6, 3 Dec 2026).
 *
 * NA-5, Subscribe: a feed link opened as `webcal://` is Calendar's own Subscribe prompt on an iPhone, an iPad or a Mac,
 * so Subscribe opens it instead of copying the link. Elsewhere (Windows, Android) a webcal link may open nothing, so the
 * sheet keeps Copy link and offers Subscribe only where Apple's Calendar answers.
 *
 * Not in the app yet. Capacitor hands a top-level navigation to iOS only when its host is not in `allowNavigation`
 * (WebViewDelegationHandler.decidePolicyFor): `app-settings:` has no host and goes out, but a feed's webcal link carries
 * helmsportslabs.com, which is allowed, so the WebView would try to load it itself and nothing would open. The app keeps
 * Copy link until a native piece opens webcal links with `UIApplication.shared.open` (a plugin's `shouldOverrideLoad`),
 * which needs an App Store build.
 *
 * NA-6, Add to Calendar: one event as a calendar file (/api/calendar/events/<id>/ics, the calendar page's access). In
 * Safari a `text/calendar` answer opens iOS's event preview, with Add. Not in the app yet: WKWebView shows the file as
 * text and has no preview of its own, so the app needs a native piece (EventKitUI's EKEventEditViewController, from an App
 * Store build); the capability it would declare is `calendarEventV1` (src/lib/native/capabilities.ts), not shipped.
 */

/** The single-event calendar file. */
export function eventIcsHref(id: string): string {
  return `/api/calendar/events/${encodeURIComponent(id)}/ics`;
}

/** A feed's https URL as the webcal link Calendar subscribes to. */
export function webcalUrl(url: string): string {
  return url.replace(/^https?:/, 'webcal:');
}

/** Whether a webcal link opens Calendar's Subscribe prompt here: Safari on an Apple device (an iPad reports itself as a Mac); not the app (above). */
export function opensWebcal(nav: Pick<Navigator, 'userAgent'> | undefined = typeof navigator === 'undefined' ? undefined : navigator): boolean {
  if (isNativeApp()) return false;
  return !!nav && /iPhone|iPad|iPod|Macintosh/.test(nav.userAgent);
}

/** A full navigation, never the router's: neither a webcal link nor a calendar file is a page. */
export function openInCalendar(url: string): void {
  window.location.assign(url);
}

/** How recently a calendar app must have read a feed for it to count as subscribed. Apps poll about hourly. */
export const LIVE_FEED_DAYS = 7;

/** Whether one of the person's feeds was read by a calendar app lately: then their calendar already has the event. */
export function hasLiveFeed(feeds: ReadonlyArray<{ last_synced_at?: string | null }>, now: number = Date.now()): boolean {
  return feeds.some((f) => !!f.last_synced_at && now - Date.parse(f.last_synced_at) <= LIVE_FEED_DAYS * 86_400_000);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The person's device-local date, YYYY-MM-DD (the team's day differs by at most one at its edges: harmless here). */
function localToday(now: Date): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

/**
 * Whether an event's peek offers Add to Calendar: a real team event (not a class, busy time or trip), not cancelled, not
 * over, on the web, and only when the person's calendar doesn't already have it through a live feed (`live` is null
 * while that is being read: not offered yet).
 */
export function offersAddToCalendar(e: ChCalEvent, live: boolean | null, now: Date = new Date(), native: boolean = isNativeApp()): boolean {
  if (native || live !== false) return false;
  if (e.type === 'class' || e.type === 'busy' || e.trip || e.cancelled || !UUID.test(e.id)) return false;
  return (e.span?.to ?? e.date) >= localToday(now);
}

let feedsRead: Promise<boolean> | null = null;

/** Test-only: forget the session's reading. */
export function __resetLiveFeedForTests(): void {
  feedsRead = null;
}

/** Called after a feed is created, replaced or removed (SubscribeSheet), so the next peek reads the links again. */
export function forgetLiveFeed(): void {
  feedsRead = null;
}

/**
 * Whether the person has a live feed, read once a session (the calendar page's peeks share it). A failed read counts as
 * none, so the item is offered: adding an event twice is the smaller harm than never offering it. Never in the app.
 */
export function useLiveFeed(): boolean | null {
  const [live, setLive] = useState<boolean | null>(null);
  useEffect(() => {
    if (isNativeApp()) return;
    let on = true;
    // Through a resolved promise, so a call that throws at once lands in the catch like one that rejects.
    feedsRead ??= Promise.resolve()
      .then(() => getCalendarFeeds())
      .then((r) => (r?.success ? hasLiveFeed(r.data ?? []) : false))
      .catch((err) => {
        chReport(err, { surface: 'calendar.addToCalendar', severity: 'low' });
        return false;
      });
    void feedsRead.then((v) => {
      if (on) setLive(v);
    });
    return () => {
      on = false;
    };
  }, []);
  return live;
}
