'use client';

import { AnimatePresence, m } from 'motion/react';
import { WifiOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useOfflineSyncStatus } from '@/stores/offline-sync-store';
import { Icon } from '../ui/Icon';
import { haptic } from '../lib/haptics';
import { chTween } from '../lib/motion';
import { useChReducedMotion } from '../lib/reduced-motion';
import { chTrail } from '../lib/track';
import { plural } from '../lib/plural';
import { usePhoneChromeState } from './phone-chrome';

/** The line under the headline when round scoring is waiting on this device (rounds, holes and shots in IndexedDB). */
export function pendingLine(total: number): string | null {
  if (!(total > 0)) return null;
  return `${plural(total, 'change')} saved on this device will sync when you reconnect.`;
}

/**
 * CH-1901: a slim banner under the top bar while the device is offline. Saves
 * are refused with CH-1903 instead of spinning; only round scoring keeps going
 * (it is held on the device and synced later), so the copy says exactly that.
 * When the offline queue holds anything, the banner counts it. The banner
 * clears itself when the connection comes back.
 *
 * What VoiceOver hears comes from one status line that is on the page from the start and is filled as the connection
 * drops: a live region mounted with its words already in it is often not read at all (MDN, ARIA live regions). The drawn
 * banner is hidden from assistive tech so the words are said once (audit 2026-12-03, L1-L2).
 */
export function OfflineBanner() {
  const [offline, setOffline] = useState(false);
  const reduced = useChReducedMotion();
  const pending = pendingLine(useOfflineSyncStatus().pendingCount.total);
  // An immersive screen (the shot screen) hides the top bar, so the sticky banner sat over its Exit and Card and pushed
  // its result chips under the bar (F-0011). It steps aside there; the screen says offline itself (the track's CH-11901).
  const { immersive } = usePhoneChromeState();
  useEffect(() => {
    const sync = () => {
      const now = navigator.onLine === false;
      setOffline((was) => {
        if (was !== now) {
          chTrail(now ? 'went offline' : 'back online');
          // CH-1706: the OS warning as the connection drops; CH-1605: the banner fades in and out.
          if (now) haptic('warning');
        }
        return now;
      });
    };
    sync();
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    return () => {
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', sync);
    };
  }, []);
  const shown = offline && !immersive;
  const words = 'You’re offline. You can keep reading and keep scoring a round; other changes need a connection.';
  return (
    <>
      <p className="ch-sr-only" role="status">
        {shown ? (pending ? `${words} ${pending}` : words) : ''}
      </p>
      <AnimatePresence initial={false}>
        {shown && (
          <m.div
            className="ch-offline"
            aria-hidden="true"
            data-ch-code="CH-1901"
            initial={reduced ? { opacity: 0 } : { opacity: 0, transform: 'translateY(-6px)' }}
            animate={{ opacity: 1, transform: 'translateY(0px)' }}
            exit={{ opacity: 0 }}
            transition={chTween('base', reduced)}
          >
            <Icon icon={WifiOff} size={15} />
            <span>
              {words}
              {pending && <span data-ch-offline-pending=""> {pending}</span>}
            </span>
          </m.div>
        )}
      </AnimatePresence>
    </>
  );
}
