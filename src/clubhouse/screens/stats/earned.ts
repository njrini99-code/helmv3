'use client';

import { useLayoutEffect, useRef, type RefObject } from 'react';
import { useChangedValue, type ChChangedValueOptions } from '../../lib/changed-value';
import { CH_DUR_MS, CH_EASE_IOS_CSS } from '../../lib/motion';
import { chMotionModeNow, useChReducedMotion } from '../../lib/reduced-motion';

/**
 * Earned change for the data widgets (motion audit 2026-12-03, Lane 3; `.claude/rules/clubhouse.md`, "Earned change"). A
 * widget moves only when its value changes after mount (`useChangedValue`): its first paint is the final value with nothing
 * running, and Reduce Motion or Animations off show the end state at once. Each moves on the compositor (transform,
 * opacity, `scale`) through the Web Animations API with a cubic, never `linear()`; a goal or dial arc is the one paint
 * property, kept small. Every hook returns a ref for the element that moves and starts its animation in a layout effect,
 * so the first frame of the new value is already the animation's first frame.
 */

/** Whether a widget may move right now: motion on, not reduced, and an element that can animate. */
export function earnedMotionOn(el: Element | null, reduced: boolean): el is Element {
  return !!el && !reduced && chMotionModeNow() === 'full' && typeof el.animate === 'function';
}

/**
 * Runs `play` once per change after mount, with the value it changed from, when motion is on. `changed` runs for every change
 * whatever the motion setting (a haptic is feedback, not motion: Reduce Motion keeps it).
 */
function useOnChange<T, E extends Element>(
  value: T,
  play: (el: E, from: T, to: T) => Animation | Animation[] | void,
  options?: ChChangedValueOptions<T>,
  changed?: (from: T, to: T) => void,
): RefObject<E | null> {
  const ref = useRef<E | null>(null);
  const { from, seq } = useChangedValue(value, options);
  const reduced = useChReducedMotion();
  const playRef = useRef(play);
  playRef.current = play;
  const changedRef = useRef(changed);
  changedRef.current = changed;
  const done = useRef(0);
  useLayoutEffect(() => {
    if (seq === done.current) return undefined;
    done.current = seq;
    if (from === undefined) return undefined;
    changedRef.current?.(from, value);
    const el = ref.current;
    if (!earnedMotionOn(el, reduced)) return undefined;
    const run = playRef.current(el as E, from, value);
    const runs = run ? (Array.isArray(run) ? run : [run]) : [];
    return () => runs.forEach((r) => r.cancel());
    // Keyed on the change alone: a re-render with the same value never replays it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seq]);
  return ref;
}

/**
 * W3, a change chip settling: when what it says changes, it fades in and slides 4 px into place over the base beat on the
 * iOS curve, from below when the change is up and from above when it is down. Its glyph and words say the direction, so
 * colour is never the only sign.
 */
export function useChipSettle<E extends HTMLElement = HTMLElement>(said: string, direction: 'up' | 'down' | 'flat'): RefObject<E | null> {
  const dir = useRef(direction);
  dir.current = direction;
  return useOnChange<string, E>(said, (el) => {
    const dy = dir.current === 'down' ? -4 : 4;
    return el.animate([{ opacity: 0, transform: `translateY(${dy}px)` }, { opacity: 1, transform: 'none' }], { duration: CH_DUR_MS.base, easing: CH_EASE_IOS_CSS });
  });
}

/**
 * W4, a goal's fill on a real change: from where it stood at the last view (`persistKey`, so once per new value since then)
 * to where it is, by `scaleX` from its leading edge over the marks beat on the iOS curve. `onCross` runs when the change
 * reaches the goal (the success haptic, the one feedback); never on first paint.
 */
export function useGoalFill<E extends HTMLElement = HTMLElement>(progress: number, persistKey: string | undefined, onCross?: () => void): RefObject<E | null> {
  const cross = useRef(onCross);
  cross.current = onCross;
  return useOnChange<number, E>(
    progress,
    (el, from, to) => {
      if (!(to > 0)) return undefined;
      const start = Math.max(0, Math.min(1, from / to));
      return el.animate([{ transform: `scaleX(${start})`, transformOrigin: 'left' }, { transform: 'none', transformOrigin: 'left' }], { duration: CH_DUR_MS.marks, easing: CH_EASE_IOS_CSS });
    },
    persistKey ? { persistKey } : undefined,
    (from, to) => {
      if (from < 100 && to >= 100) cross.current?.();
    },
  );
}

/**
 * W5, a dial's arc moving to its new value: the arc's dash length travels from the old value to the new over the marks beat on
 * the iOS curve. Paint, but on a 44 px dial. `dash(v)` gives the arc's `stroke-dasharray` for a value.
 */
export function useArcMove<E extends SVGElement = SVGElement>(value: number, dash: (v: number) => string): RefObject<E | null> {
  const toDash = useRef(dash);
  toDash.current = dash;
  return useOnChange<number, E>(value, (el, from, to) =>
    el.animate([{ strokeDasharray: toDash.current(from) }, { strokeDasharray: toDash.current(to) }], { duration: CH_DUR_MS.marks, easing: CH_EASE_IOS_CSS }),
  );
}

/** W8, a sparkline's last point on a data change: it scales 0.6 to 1 over the release beat on the iOS curve, once. */
export function useLastPointPop<E extends HTMLElement = HTMLElement>(key: string): RefObject<E | null> {
  return useOnChange<string, E>(key, (el) => el.animate([{ scale: '0.6' }, { scale: '1' }], { duration: CH_DUR_MS.release, easing: CH_EASE_IOS_CSS }));
}
