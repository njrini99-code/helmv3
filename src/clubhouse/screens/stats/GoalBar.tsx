'use client';

import { haptic } from '../../lib/haptics';
import { useGoalFill } from './earned';

/**
 * A goal's or focus area's bar (look-09, "make it specific to what it is displaying"): a target is a benchmark of its own, so the
 * bar runs from where it started to the target, filled to how far along it is, with the target as the tick at its end. It reads
 * `progressOf` only, so a goal with no baseline draws no bar (the caller writes it as text). Its start and target labels stay
 * readable; only the rail is hidden from a screen reader.
 *
 * W4 (motion audit 2026-12-03, decision 9; `.claude/rules/clubhouse.md`, "Earned change"): with an `id`, the fill moves once per
 * new value since this device last showed the goal, from where it stood to where it is (scaleX over the marks beat on the iOS
 * curve), and the success haptic fires only when that change reaches the target. First paint, a revisit with the same value,
 * Reduce Motion and Animations off show it in place. The goal's own words carry the state, never the fill alone.
 */
export function GoalBar({ id, progress, start, target }: { id?: string; progress: number; start: string; target: string }) {
  const p = Math.max(0, Math.min(100, progress));
  const fill = useGoalFill<HTMLElement>(p, id ? `goal:${id}` : undefined, () => haptic('success'));
  return (
    <span className="ch-shs-gbar">
      {/* Only the rail is drawing: the start and target under it are read, as the goal's line was (a screen reader hears its target). */}
      <span className="ch-shs-gbar__t" aria-hidden="true">
        <i ref={fill} style={{ width: `${p}%` }} />
      </span>
      <span className="ch-shs-gbar__k ch-num">
        <span>Start {start}</span>
        <span>Target {target}</span>
      </span>
    </span>
  );
}
