'use client';

import { useEffect, useState } from 'react';

/** The part of the Screen Wake Lock API this uses (a sentinel the browser can also release on its own). */
interface Sentinel {
  released: boolean;
  release: () => Promise<void>;
  addEventListener: (type: 'release', listener: () => void) => void;
}
interface WakeLockApi {
  request: (type: 'screen') => Promise<Sentinel>;
}

/**
 * Keeps the screen on while a screen that is glanced at is up: the round's shot screen (wave 9, owner decision A: on the
 * course the phone otherwise locks between shots) and Practice's Run while practice is live (PRAC-4, owner pick A, 3 Dec
 * 2026). It asks for a screen wake lock while `active` and the page is visible, asks again when the page comes back (the
 * browser drops the lock when the page is hidden) and lets it go when `active` turns false or on unmount. Where the API
 * is missing, or the browser refuses (low battery, a WebView without it), it does nothing and says nothing: the screen
 * locks as it always has.
 *
 * Returns whether the lock is held right now, so a screen can say so only when it is true. It is false on the server and
 * on the first render, so a page hydrates the same with or without the API.
 */
export function useWakeLock(active = true): boolean {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (!active || typeof navigator === 'undefined' || typeof document === 'undefined') return undefined;
    const api = (navigator as Navigator & { wakeLock?: WakeLockApi }).wakeLock;
    if (!api || typeof api.request !== 'function') return undefined;
    let sentinel: Sentinel | null = null;
    let asking = false;
    let gone = false;
    const letGo = (s: Sentinel) => {
      Promise.resolve()
        .then(() => s.release())
        // Already released by the browser: nothing to let go.
        .catch(() => {});
    };
    const ask = () => {
      if (gone || asking || (sentinel && !sentinel.released) || document.visibilityState !== 'visible') return;
      asking = true;
      let pending: Promise<Sentinel>;
      try {
        pending = api.request('screen');
      } catch {
        // The browser refused (no permission, low battery): the screen locks as it always has.
        asking = false;
        return;
      }
      pending.then(
        (s) => {
          asking = false;
          // Unmounted (or switched off) while the request was out: let it go at once.
          if (gone) return letGo(s);
          sentinel = s;
          setHeld(true);
          s.addEventListener('release', () => {
            if (sentinel !== s) return;
            sentinel = null;
            if (!gone) setHeld(false);
          });
        },
        () => {
          asking = false;
        },
      );
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') ask();
    };
    ask();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      gone = true;
      document.removeEventListener('visibilitychange', onVisibility);
      if (sentinel) letGo(sentinel);
      sentinel = null;
      setHeld(false);
    };
  }, [active]);
  return held;
}
