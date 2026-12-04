'use client';

import { useSyncExternalStore } from 'react';

/** The device's own time zone ("America/Phoenix"), or null where it can't be read. */
export function readDeviceZone(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    return null;
  }
}

const never = () => () => {};

/**
 * CAL-11: the device's time zone, read only in the browser. The server and the hydrating render see null, so the page
 * renders the same on both and the comparison appears just after mount (no hydration mismatch). It doesn't change while
 * the page is open.
 */
export function useDeviceZone(): string | null {
  return useSyncExternalStore(never, readDeviceZone, () => null);
}
