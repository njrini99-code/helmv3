'use client';

import { useEffect, useState } from 'react';

/**
 * The current time, after hydration only. Server and first client render get
 * null, so relative labels ("Tomorrow", "Now") never mismatch during hydration.
 * Ticks once a minute.
 *
 * `onVisible` (PRAC-6, 3 Dec 2026; off by default): also tick the moment the page comes back into view, so a phone pocketed
 * mid-practice shows the stop that is on now at once, not up to an interval later. Run ticks the same way.
 */
export function useNow(intervalMs = 60_000, options: { onVisible?: boolean } = {}): Date | null {
  const [now, setNow] = useState<Date | null>(null);
  const onVisible = !!options.onVisible;
  useEffect(() => {
    const tick = () => setNow(new Date());
    const seen = () => {
      if (document.visibilityState === 'visible') tick();
    };
    tick();
    const id = window.setInterval(tick, intervalMs);
    if (onVisible) document.addEventListener('visibilitychange', seen);
    return () => {
      window.clearInterval(id);
      if (onVisible) document.removeEventListener('visibilitychange', seen);
    };
  }, [intervalMs, onVisible]);
  return now;
}
