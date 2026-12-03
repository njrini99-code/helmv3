'use client';

import { CH_DUR_MS, CH_EASE_IOS, CH_EASE_IOS_CSS, CH_SWIPE, chBezier } from '../lib/motion';
import { releaseSpeed } from '../lib/sheet-drag';

/**
 * The web side of the iPhone's edge swipe back (docs/clubhouse/phone/shell-gestures.md). A pushed phone screen follows
 * a finger that starts within the left edge, the page beneath draws back as it goes, and letting go either pops the
 * screen or springs it back. This file is the part with no DOM in it: the state machine that reads the finger, the
 * thresholds, and the rules for when the gesture may run at all. `use-edge-swipe.ts` binds it to a screen.
 */

/*
 * The thresholds are the vocabulary's (CH_SWIPE, lib/motion.ts; MOTION-AND-VISUAL 3.3): the gesture starts only within
 * `edge` px of the left edge, where iOS's own back swipe begins; let go past `commitProgress` of the width, or flicked
 * faster than `commitVelocity` px/ms once it has moved a little (700 points a second, as UIKit's), and the screen pops.
 */
/** A finger must travel this far before the gesture decides whether it is a swipe or a scroll. */
export const CH_EDGE_SLOP_PX = 8;
/** …and further when it landed away from the edge (M2), where most touches are scrolls and taps. */
export const CH_CONTENT_SLOP_PX = 12;

/**
 * M2: whether a finger that lands at `target`, away from the edge, must be left to what it landed on rather than start a
 * swipe back. Anything that reads a sideways finger itself: a field, a slider, a switch, a segmented control, a swipe
 * row, an element that takes horizontal touches (`touch-action: pan-y`, as the Month grid and the Bell cards do), an
 * opt-out (`data-ch-no-back`), or a sideways scroller that can still scroll back (a finger moving right scrolls it).
 */
export function backSwipeBlockedAt(target: EventTarget | null, root: Element): boolean {
  for (let n = target instanceof Element ? target : null; n && n !== root.parentElement; n = n.parentElement) {
    if (n.matches('input, textarea, select, [contenteditable], [role="slider"], [role="switch"], [data-ch-no-back], .ch-seg, [data-ch-swipe-row]')) return true;
    const st = getComputedStyle(n);
    if (st.touchAction.includes('pan-y') && !st.touchAction.includes('pan-x')) return true;
    if ((st.overflowX === 'auto' || st.overflowX === 'scroll') && n.scrollWidth > n.clientWidth && n.scrollLeft > 0) return true;
    if (n === root) break;
  }
  return false;
}
/** …and a flick counts only after the screen has moved this much. */
const FLICK_MIN_PX = 10;
/**
 * A pushed screen (PhoneScreen, use-edge-swipe.ts) still waits this long after it mounts (its 462ms entry spring) before
 * its swipe arms. A pushed route page doesn't: it is grabbed where it stands (C1, use-route-swipe.ts).
 */
export const CH_EDGE_ENTRY_SETTLE_MS = 480;

/** The shortest a released swipe's finish runs, as a share of the reveal beat (MOTION-AND-VISUAL 3.3): 182 ms. */
export const CH_SWIPE_FINISH_FLOOR = 0.35;

/** The iOS curve's starting slope (0.72 / 0.32): it leaves at 2.25 times its average speed. */
const IOS_START_SLOPE = CH_EASE_IOS[1] / CH_EASE_IOS[0];

/**
 * A released back swipe's finish (MOTION-AND-VISUAL 3.3): from where the finger let go, over at most 520 ms times the
 * share of the way still to go (`left`, 0 to 1), never under 35% of 520, on the iOS curve. A commit's way is what is left
 * to the right edge; a cancel's is the way home, on the same curve. Above the floor the finish averages the width per
 * 520 ms (0.75 px/ms on a 390 px phone) and the iOS curve leaves at 2.25 times that, about 1.7 px/ms, so a page let go at
 * a flick's 0.7 px/ms does not slow as it is handed over.
 *
 * The release speed is handed to the settle (motion audit 2026-12-03, B2; research synthesis section 1, "release keeps
 * the finger's speed"): given `speed`, the finger's px/ms toward where the page is going, and the page's `width`, a
 * finger faster than that start shortens the finish to 2.25 x the way left / speed, so the curve leaves at the finger's
 * own speed rather than slower; never under the floor's 182 ms, never longer than the share's. Without them, or for a
 * finger moving away, it is the share's length alone. Only a page let go within 35% of its end starts slower.
 */
export function swipeFinish(left: number, { speed = 0, width = 0 }: { speed?: number; width?: number } = {}): { ms: number; easing: string; ease: (p: number) => number } {
  const share = Math.max(CH_SWIPE_FINISH_FLOOR, Math.min(1, Number.isFinite(left) ? left : 1));
  const most = CH_DUR_MS.reveal * share;
  const floor = CH_DUR_MS.reveal * CH_SWIPE_FINISH_FLOOR;
  const way = Math.max(0, Math.min(1, Number.isFinite(left) ? left : 1)) * (Number.isFinite(width) ? width : 0);
  const matched = speed > 0 && way > 0 && Number.isFinite(speed) ? Math.max(floor, (IOS_START_SLOPE * way) / speed) : most;
  return { ms: Math.round(Math.min(most, matched)), easing: CH_EASE_IOS_CSS, ease: chBezier(CH_EASE_IOS) };
}

export type EdgePhase = 'idle' | 'pending' | 'dragging' | 'refused';
export type EdgeOutcome = 'commit' | 'cancel';

export interface EdgeFrame {
  /** How far the screen is from rest, in pixels (never negative, never past the width). */
  offset: number;
  /** `offset` as a share of the width, 0 to 1. */
  progress: number;
  /** Past the commit mark: letting go now pops the screen. */
  past: boolean;
}

/** A move. No haptic marks the commit mark, either way: iOS's back swipe is silent (MOTION-AND-VISUAL 3.3, 3.10). */
export interface EdgeMove {
  /** The swipe owns this touch: the caller stops the page from scrolling with it. */
  claim: boolean;
  /** The screen's place now, when the swipe owns the touch. */
  frame: EdgeFrame | null;
}

export interface EdgeRelease {
  outcome: EdgeOutcome;
  /** Where the screen was let go, in pixels. */
  offset: number;
  /** The finger's speed toward closing as it let go, px per ms (negative: it was drawing back). */
  speed: number;
}

const NONE: EdgeMove = { claim: false, frame: null };

/**
 * One touch's worth of state. `start` arms it when the finger lands in the edge zone; `move` decides, after a few
 * pixels, whether the touch is a swipe (mostly rightward) or a scroll (anything else, which then wins for the rest of
 * the touch); `end` reads the release. Vertical scroll always wins when the first travel is vertical.
 *
 * `from` is where the screen already is when the finger lands, in pixels: a push still sliding in is grabbed where it
 * stands (C1, rows 2 and 89), so the finger's travel adds to that rather than starting the screen from rest.
 */
export function createEdgeSwipe(width: number, from = 0, { anywhere = false }: { anywhere?: boolean } = {}) {
  let phase: EdgePhase = 'idle';
  // M2: a finger that lands away from the edge may also swipe back, but it must travel further and more plainly
  // sideways first (twice as far across as down), so a scroll that wanders right stays a scroll.
  const slop = anywhere ? CH_CONTENT_SLOP_PX : CH_EDGE_SLOP_PX;
  const across = anywhere ? 2 : 1;
  let x0 = 0;
  let y0 = 0;
  let offset = 0;
  let past = false;
  let samples: Array<[number, number]> = [];
  const mark = Math.max(1, width) * CH_SWIPE.commitProgress;
  const base = Math.min(Math.max(0, width), Math.max(0, from));

  const reset = () => {
    phase = 'idle';
    offset = 0;
    past = false;
    samples = [];
  };

  return {
    get phase(): EdgePhase {
      return phase;
    },
    /** Arms the gesture for a finger landing at `x`; false when it landed outside the edge zone (or one is under way). */
    start(x: number, y: number, t: number): boolean {
      if (phase === 'pending' || phase === 'dragging') return false;
      reset();
      if ((!anywhere && x > CH_SWIPE.edge) || x < 0 || !(width > 0)) {
        phase = 'refused';
        return false;
      }
      x0 = x;
      y0 = y;
      offset = base;
      past = base >= mark;
      samples = [[t, base]];
      phase = 'pending';
      return true;
    },
    move(x: number, y: number, t: number): EdgeMove {
      if (phase === 'idle' || phase === 'refused') return NONE;
      const dx = x - x0;
      const dy = y - y0;
      if (phase === 'pending') {
        if (Math.hypot(dx, dy) < slop) return NONE;
        // Vertical (or leftward) first travel is a scroll's: it wins for the rest of this touch.
        if (!(dx > 0 && dx > across * Math.abs(dy))) {
          phase = 'refused';
          return NONE;
        }
        phase = 'dragging';
      }
      offset = Math.min(width, Math.max(0, base + dx));
      samples.push([t, offset]);
      if (samples.length > 12) samples.shift();
      past = offset >= mark;
      return { claim: true, frame: { offset, progress: offset / width, past } };
    },
    /** The finger lifted: null when this touch was never a swipe. */
    end(t: number): EdgeRelease | null {
      const dragging = phase === 'dragging';
      const where = offset;
      const speed = dragging ? releaseSpeed(samples, t) : 0;
      reset();
      phase = 'idle';
      if (!dragging) return null;
      let outcome: EdgeOutcome;
      if (speed < -CH_SWIPE.commitVelocity) outcome = 'cancel';
      else if (where > FLICK_MIN_PX && speed > CH_SWIPE.commitVelocity) outcome = 'commit';
      else outcome = where >= mark ? 'commit' : 'cancel';
      return { outcome, offset: where, speed };
    },
    /** The system took the touch (iOS's own swipe, a call): forget it without an outcome. */
    cancel(): void {
      reset();
    },
  };
}

interface HelmNavWindow {
  webkit?: { messageHandlers?: { helmNav?: unknown } };
  __helmNativeSwipe?: boolean;
}

/**
 * Whether the web gesture may run. Mobile Safari always (it has no native swipe of ours to compete with). The iOS app's
 * WebView has WKWebView's own back gesture on, which plays the pop itself over a snapshot; the web one runs there only
 * when the page has been told that gesture is off: the `helmNav` bridge exists and the shell has set
 * `window.__helmNativeSwipe` to false (the native shell turns it off for a round, a sheet, a dialog, and while a pushed
 * screen holds the swipe through `claimWebSwipe`). Read when a finger lands, because the shell changes it while the page
 * is open.
 */
export function nativeSwipeIsOff(win: Window = window, inApp = false): boolean {
  const w = win as unknown as HelmNavWindow;
  const bridge = w.webkit?.messageHandlers?.helmNav != null;
  // The bridge only exists in the app, so its presence is itself the answer to "is this the app".
  if (!inApp && !bridge) return true;
  return bridge && w.__helmNativeSwipe === false;
}

interface HelmNavPoster {
  webkit?: { messageHandlers?: { helmNav?: { postMessage?: (body: { webSwipe: boolean }) => void } } };
  __helmWebSwipeResync?: () => void;
}

type SwipePoster = { postMessage: (body: { webSwipe: boolean }) => void };

/** How many mounted screens hold the swipe, and what the shell was last told (per bridge object). */
let swipeClaims = 0;
let toldShell: boolean | null = null;
let toldBridge: SwipePoster | null = null;
let flushQueued = false;

function helmNavPoster(win: Window): SwipePoster | null {
  const handler = (win as unknown as HelmNavPoster).webkit?.messageHandlers?.helmNav;
  return handler && typeof handler.postMessage === 'function' ? (handler as SwipePoster) : null;
}

/** Tells the shell whether a screen holds the swipe once the commit that changed it is over, so a push over a push is one message, not off then on. */
function flushSwipeClaim(): void {
  flushQueued = false;
  const handler = helmNavPoster(window);
  if (!handler) return;
  if (handler !== toldBridge) {
    toldBridge = handler;
    toldShell = null;
  }
  const want = swipeClaims > 0;
  if (want === toldShell) return;
  toldShell = want;
  try {
    handler.postMessage({ webSwipe: want });
  } catch {
    // A bridge that refuses the message leaves the native swipe as it was: on.
  }
}

function scheduleSwipeClaim(): void {
  if (flushQueued) return;
  flushQueued = true;
  queueMicrotask(flushSwipeClaim);
}

/**
 * Holds the iPhone app's edge swipe for the web gesture while a pushed screen that can be swiped back is up
 * (shell-gestures.md, "Who runs it"). It posts `{ webSwipe: true }` to the `helmNav` bridge; the shell then turns its
 * own WKWebView swipe off and sets `window.__helmNativeSwipe` to false, which is what lets `nativeSwipeIsOff` run the web
 * one. The returned release posts `{ webSwipe: false }` once no screen holds it. Claims are counted, so a screen pushed
 * over another hands the swipe on without the shell turning its own back on in between. No bridge (Mobile Safari, the
 * desktop): nothing is posted. An older shell ignores the key and keeps its own swipe. The shell drops the claim on every
 * page load and asks again through `window.__helmWebSwipeResync`, so a claim never outlives the page that made it.
 */
export function claimWebSwipe(win: Window = window): () => void {
  if (!helmNavPoster(win)) return () => {};
  (win as unknown as HelmNavPoster).__helmWebSwipeResync = () => {
    toldShell = null;
    flushSwipeClaim();
  };
  swipeClaims += 1;
  scheduleSwipeClaim();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    swipeClaims = Math.max(0, swipeClaims - 1);
    scheduleSwipeClaim();
  };
}

/** The routes the native shell leaves its own swipe off on (GolfBridgeViewController.isTrackingRoute). */
export function isTrackingRoute(url: string): boolean {
  return url.includes('/golf/dashboard/rounds/new') || url.includes('/golf/dashboard/rounds/continue');
}

/** An open sheet or dialog (NativeSwipeBackBridge's list, plus Clubhouse's native dialogs and popovers): the swipe would act under it. */
const OPEN_OVERLAY =
  '[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"], dialog[open], [data-vaul-drawer][data-state="open"]';

export function overlayIsOpen(doc: Document = document): boolean {
  if (doc.querySelector(OPEN_OVERLAY)) return true;
  try {
    return doc.querySelector('[popover]:popover-open') != null;
  } catch {
    // An engine without :popover-open has no popovers to be open.
    return false;
  }
}

/** The screen's Back, as the bar draws it: a chevron link ("Cancel" is a text action, and a swipe must not abandon a form). */
export function findScreenBack(screen: ParentNode): HTMLButtonElement | null {
  const back = screen.querySelector<HTMLButtonElement>('.ch-pbar__back:not(.is-text)');
  return back && !back.disabled && back.getAttribute('aria-disabled') !== 'true' ? back : null;
}

/**
 * Whether the screen's bar draws a chevron Back at all, disabled or not: the screens that hold the swipe in the app. A
 * disabled Back still holds it, so the native swipe cannot go back past a screen that says not now.
 */
export function hasChevronBack(screen: ParentNode): boolean {
  return screen.querySelector('.ch-pbar__back:not(.is-text)') != null;
}

/** Everything that decides whether a finger landing at the edge may start a swipe, in the order a person would hit it. */
export function edgeSwipeAllowed({ win = window, doc = document, inApp = false }: { win?: Window; doc?: Document; inApp?: boolean } = {}): boolean {
  if (!nativeSwipeIsOff(win, inApp)) return false;
  if (isTrackingRoute(win.location.pathname)) return false;
  return !overlayIsOpen(doc);
}
