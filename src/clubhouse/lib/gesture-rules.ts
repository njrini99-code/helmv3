/**
 * The numbers every gesture and notice in Clubhouse shares, and the decisions a drag makes as the finger lets go, as pure
 * rules (component behaviour audit, 3 Dec 2026; constitution Article XVII). One place, so a long press, a toast's life or
 * a sheet's close can't drift between screens. Table-tested in `lib/__tests__/gesture-rules.test.ts`.
 */

/**
 * A finger held still this long opens a row's context menu (C8, owner decision 14): UIKit's `UILongPressGestureRecognizer`
 * and React Aria's `useLongPress` use 500 ms.
 */
export const CH_LONG_PRESS_MS = 500;
/**
 * The owner-set hold for a peek (CH-1830), a message's actions (MOT-HOLD-2), Send's Notify anyway (CH-7770) and the
 * calendar's hold-to-lift (OC-1): 450 ms. It is kept apart from `CH_LONG_PRESS_MS` on purpose; making the two one length
 * is the owner's call (component behaviour audit 2026-12-03, M4, open question Q2).
 */
export const CH_PEEK_HOLD_MS = 450;
/** A finger that moves further than this before the long press fires is scrolling or swiping, not holding. */
export const CH_LONG_PRESS_SLOP_PX = 10;

/**
 * The shortest life of a confirmation toast (constitution Article XVII, 1 Dec 2026: "at least 5 s"; it replaces the motion
 * spec's 2.4 s of 15 Nov). Its clock waits while it is pressed, hovered, focused or the page is hidden (ui/Toast.tsx).
 */
export const CH_TOAST_MIN_MS = 5000;

/** A drag down past this share of the sheet's height closes it (Vaul; motion spec 15 Nov 3.4, S3.3). */
export const CH_SHEET_CLOSE_FRACTION = 0.25;
/** Where a sheet has no measured height yet (a test page, a sheet still laying out), past this many pixels instead. */
export const CH_SHEET_CLOSE_PX = 80;
/** A flick faster than this (px per ms) closes it too (Vaul's 0.4)… */
export const CH_SHEET_FLICK_PX_PER_MS = 0.4;
/** …once it has moved this far, so a tap's jitter never reads as a flick. */
export const CH_SHEET_FLICK_MIN_PX = 10;
/**
 * CB-2 (owner pick, 3 Dec 2026): a sheet with a medium detent (Calendar's phone event editor) rests showing this share of
 * the screen's height, as iOS's medium detent does…
 */
export const CH_SHEET_MEDIUM_SHARE = 0.5;
/** …has no medium when that would sit less than this far below its full height (it is short enough already)… */
export const CH_SHEET_MEDIUM_MIN_PX = 120;
/** …and dims the page behind it this much at medium (full at large), so the day reads as context, not as something to tap. */
export const CH_SHEET_MEDIUM_DIM = 0.4;

/** A toast swiped this far toward the edge its stack sits on, or flicked, is dismissed (CH-1614). */
export const CH_TOAST_SWIPE_PX = 40;
export const CH_TOAST_FLICK_PX_PER_MS = 0.5;
export const CH_TOAST_FLICK_MIN_PX = 10;

/** A switch's thumb travels this far between off and on, and a move shorter than the slop is still a tap (GES-12). */
export const CH_SWITCH_TRAVEL_PX = 17;
export const CH_SWITCH_SLOP_PX = 4;

/**
 * Whether a sheet let go `offset` px toward closing, of `size` px, moving at `speed` px/ms toward closing, closes: past
 * `fraction` of its height (80 px when it has none measured), or a flick past the flick speed once it has gone 10 px.
 * A drag toward the open position (a negative offset) never closes it.
 */
export function sheetDragCloses({ offset, size, speed, fraction = CH_SHEET_CLOSE_FRACTION }: { offset: number; size: number; speed: number; fraction?: number }): boolean {
  const past = size > 0 ? size * fraction : CH_SHEET_CLOSE_PX;
  return offset > past || (offset > CH_SHEET_FLICK_MIN_PX && speed > CH_SHEET_FLICK_PX_PER_MS);
}

/** Whether a toast let go `offset` px toward its edge, moving at `speed` px/ms that way, is dismissed. */
export function toastSwipeDismisses(offset: number, speed: number): boolean {
  return offset > CH_TOAST_SWIPE_PX || (offset > CH_TOAST_FLICK_MIN_PX && speed > CH_TOAST_FLICK_PX_PER_MS);
}

/**
 * A switch's thumb dragged `dx` px from where it rested (on or off): where it stands (`at`, 0 to the travel), whether the
 * finger moved far enough to be a drag rather than a tap, and the side it lands on (the one it is nearer, as UISwitch).
 */
export function switchDragLands(from: boolean, dx: number, travel = CH_SWITCH_TRAVEL_PX): { moved: boolean; at: number; on: boolean } {
  const at = Math.min(travel, Math.max(0, (from ? travel : 0) + dx));
  return { moved: Math.abs(dx) >= CH_SWITCH_SLOP_PX, at, on: at > travel / 2 };
}
