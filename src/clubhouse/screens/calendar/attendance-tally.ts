'use client';

import { useSyncExternalStore } from 'react';

/**
 * CAL-5: what the Attendance panel last read or saved for an event, so the Day page's on-deck card can show the counts
 * without a read of its own. Kept for the page's life (module scope), keyed by event and day. Until the panel has read an
 * event, there is no tally and the card says only who is invited.
 */
export interface ChAttendanceTally {
  invited: number;
  marked: number;
  here: number;
}

const tallies = new Map<string, ChAttendanceTally>();
const listeners = new Set<() => void>();
let version = 0;

export const tallyKey = (id: string, date: string) => `${id}@${date}`;

export function reportTally(key: string, t: ChAttendanceTally): void {
  const was = tallies.get(key);
  if (was && was.invited === t.invited && was.marked === t.marked && was.here === t.here) return;
  tallies.set(key, t);
  version += 1;
  for (const l of listeners) l();
}

/** Tests only: forget every tally. */
export function clearTallies(): void {
  tallies.clear();
  version += 1;
  for (const l of listeners) l();
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

/**
 * Every tally the panel has reported, re-rendering the caller when one changes. Read-only; null on the server and while
 * hydrating, so the first render matches it.
 */
export function useAttendanceTallies(): ReadonlyMap<string, ChAttendanceTally> | null {
  const v = useSyncExternalStore(subscribe, () => version, () => -1);
  return v < 0 ? null : tallies;
}
