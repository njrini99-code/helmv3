'use client';

import { AnimatePresence, m } from 'motion/react';
import { WifiOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useOfflineSyncStatus } from '@/stores/offline-sync-store';
import { Icon } from '../ui/Icon';
import { CH_DUR, CH_EASE_IOS, CH_EASE_OUT, chFade } from '../lib/motion';
import { useChMotionMode, useChReducedMotion } from '../lib/reduced-motion';
import { chTrail } from '../lib/track';
import { plural } from '../lib/plural';
import { usePhoneChromeState } from './phone-chrome';

/** The line under the headline when round scoring is waiting on this device (rounds, holes and shots in IndexedDB). */
export function pendingLine(total: number): string | null {
  if (!(total > 0)) return null;
  return `${plural(total, 'change')} saved on this device will sync when you reconnect.`;
}

/** The banner's arrival: down from under the bar over the base beat on the iOS curve (motion audit 2026-12-03, L7). */
const IN = { duration: CH_DUR.base, ease: [...CH_EASE_IOS] as [number, number, number, number] };
/** Its way out: back up under the bar over the quick beat on ease-out, the curve things leaving ride. */
const OUT = { duration: CH_DUR.quick, ease: [...CH_EASE_OUT] as [number, number, number, number] };

/**
 * CH-1901: a slim banner under the top bar while the device is offline. Saves
 * are refused with CH-1903 instead of spinning; only round scoring keeps going
 * (it is held on the device and synced later), so the copy says exactly that.
 * When the offline queue holds anything, the banner counts it. The banner
 * clears itself when the connection comes back.
 *
 * It lies over the page, never in its flow (motion audit 2026-12-03, L7 and F8): a sticky banner in the flow pushed the
 * page down about 35 px as the connection dropped and pulled it back up as it returned. A zero-height anchor rides
 * under the bar (sticky, so it stays inside the canvas on a desk and clear of the sidebar), and the banner hangs from
 * it: it slides down from under the bar, `translateY(-100%)` to 0, over 260 ms on the iOS curve, and goes back up over
 * 180 ms on ease-out, transform and opacity only, and only for a change after mount: a page that opens offline shows
 * it in place. Under Reduce Motion it fades over the quick beat; with Animations off it
 * is there at once. No haptic marks a network drop (the haptic map: nothing on a network drop).
 *
 * What VoiceOver hears comes from one status line that is on the page from the start and is filled as the connection
 * drops: a live region mounted with its words already in it is often not read at all (MDN, ARIA live regions). The drawn
 * banner is hidden from assistive tech so the words are said once (audit 2026-12-03, L1-L2).
 */
export function OfflineBanner() {
  const [offline, setOffline] = useState(false);
  // Whether the connection has changed since the shell mounted: only then does the banner slide. A page that opens
  // already offline shows it at once (motion gate, first paint: nothing animates as the screen opens).
  const [changed, setChanged] = useState(false);
  const reduced = useChReducedMotion();
  const mode = useChMotionMode();
  const pending = pendingLine(useOfflineSyncStatus().pendingCount.total);
  // An immersive screen (the shot screen) hides the top bar, so the sticky banner sat over its Exit and Card and pushed
  // its result chips under the bar (F-0011). It steps aside there; the screen says offline itself (the track's CH-11901).
  const { immersive } = usePhoneChromeState();
  useEffect(() => {
    const sync = () => {
      const now = navigator.onLine === false;
      setOffline((was) => {
        if (was !== now) {
          // CH-1605: the banner comes and goes. CH-1706's warning haptic on the drop is retired: the map has nothing on a
          // network drop (motion audit 2026-12-03, B7), and the banner says it.
          chTrail(now ? 'went offline' : 'back online');
        }
        return now;
      });
    };
    const change = () => {
      setChanged(true);
      sync();
    };
    sync();
    window.addEventListener('online', change);
    window.addEventListener('offline', change);
    return () => {
      window.removeEventListener('online', change);
      window.removeEventListener('offline', change);
    };
  }, []);
  const shown = offline && !immersive;
  const words = 'You’re offline. You can keep reading and keep scoring a round; other changes need a connection.';
  return (
    <>
      <p className="ch-sr-only" role="status">
        {shown ? (pending ? `${words} ${pending}` : words) : ''}
      </p>
      <div className="ch-offline-anchor">
        <AnimatePresence initial={false}>
          {shown && (
            <m.div
              className="ch-offline"
              aria-hidden="true"
              data-ch-code="CH-1901"
              initial={!changed ? false : reduced ? { opacity: 0 } : { opacity: 1, transform: 'translateY(-100%)' }}
              animate={{ opacity: 1, transform: 'translateY(0%)', transition: reduced ? chFade(mode) : IN }}
              exit={reduced ? { opacity: 0, transition: chFade(mode) } : { opacity: 0, transform: 'translateY(-100%)', transition: OUT }}
            >
              <Icon icon={WifiOff} size={15} />
              <span>
                {words}
                {pending && <span data-ch-offline-pending=""> {pending}</span>}
              </span>
            </m.div>
          )}
        </AnimatePresence>
      </div>
    </>
  );
}
