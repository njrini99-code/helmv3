'use client';

import { CH_DUR_MS, CH_EASE_IOS, CH_EASE_OUT } from './motion';
import { CH_LONG_PRESS_MS } from './gesture-rules';
import { chMotionModeNow } from './reduced-motion';

/**
 * The long press (motion audit 2026-12-03, B7 and L4): one threshold for every hold in Clubhouse, a row's context menu
 * (ui/ContextMenu) and a peek (ui/Peek) alike, and the light `press` tick when it is crossed (the haptic map's threshold
 * crossing; the caller fires it, once).
 * The number itself lives with every other gesture's (lib/gesture-rules.ts).
 */
export { CH_LONG_PRESS_MS };
/** The hold-in waits this long, so a tap or the start of a scroll never dips the row. */
export const CH_HOLD_IN_DELAY_MS = 150;
/** Where the row has sunk to as the threshold is crossed. */
export const CH_HOLD_IN_SCALE = 0.975;

const bezier = (c: readonly number[]) => `cubic-bezier(${c.join(', ')})`;

export interface HoldIn {
  /** The hold ended (lifted, moved, scrolled, or crossed and opened): the row comes back over release on the iOS curve. */
  release: () => void;
}

const NONE: HoldIn = { release: () => {} };

/**
 * L4: as a finger holds a row, the row sinks from 1 to 0.975 between 150 ms and the threshold on ease-out, so the hold
 * reads as building toward something, then comes back over release (280 ms) on the iOS curve from wherever it had got
 * to, with no overshoot. It animates the `scale` property, which composes with a transform or a translate the row
 * already carries (a peek's lift, a swipe). Nothing under Reduce Motion or Animations off: the tick and what opens say it.
 */
export function holdIn(el: Element | null | undefined): HoldIn {
  if (!el || typeof (el as HTMLElement).animate !== 'function' || chMotionModeNow() !== 'full') return NONE;
  const sink = (el as HTMLElement).animate([{ scale: '1' }, { scale: String(CH_HOLD_IN_SCALE) }], {
    delay: CH_HOLD_IN_DELAY_MS,
    duration: CH_LONG_PRESS_MS - CH_HOLD_IN_DELAY_MS,
    easing: bezier(CH_EASE_OUT),
    fill: 'forwards',
  });
  let done = false;
  return {
    release: () => {
      if (done) return;
      done = true;
      const now = parseFloat(getComputedStyle(el).scale);
      sink.cancel();
      // Still inside the 150 ms wait: nothing moved, nothing to bring back.
      if (!Number.isFinite(now) || now >= 1) return;
      (el as HTMLElement).animate([{ scale: String(now) }, { scale: '1' }], { duration: CH_DUR_MS.release, easing: bezier(CH_EASE_IOS) });
    },
  };
}
