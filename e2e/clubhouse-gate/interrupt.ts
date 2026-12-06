// Pure rules for the motion gate's interruption probe (e2e/clubhouse-motion-gate.spec.ts, B3 of the motion audit
// 2026-12-03), kept apart so they are unit tested without a browser (src/clubhouse/__tests__/motion-interrupt.test.ts).
//
// A motion caught mid-flight and sent back must turn from where it is (research synthesis section 1: "every motion can
// be caught mid-flight and redirected without a jump"). The probe samples one element's vertical offset on every frame
// while a person reverses it, and two shapes fail:
//   - a pop: a step more than twice as fast as the one before it that the very next frame reverses, either going the
//     same way as before (a part jumping ahead of where it stood just as it turns: the reversal started from somewhere
//     other than where the part was) or undone at once (a one-frame flash somewhere else);
//   - a teleport: a step more than twice as fast as the previous step and as the fastest other step of the whole run.
//     A turn from near rest may restart at the curve's own starting speed (the audit measured that as a velocity
//     restart, not a jump: a cubic settle cannot carry speed), so a slow previous step alone is not a break.
// It cannot judge whether the speed is carried through the turn; that is a real-iPhone question (D-list).

/** One frame: ms since sampling began, and the element's vertical offset in px (null while it is not there). */
export type InterruptRow = [at: number, y: number | null, ...rest: unknown[]];

/** Frames closer together than this are one frame (a rAF that ran twice in a paint), so speed is not divided by ~0. */
const MERGE_MS = 4;
/** Steps smaller than this are rounding, not motion. */
const MIN_PX = 2;

/** One sentence per break, sorted. Empty is a clean reversal. */
export function judgeInterrupt(rows: InterruptRow[], label: string): string[] {
  const frames: Array<{ at: number; y: number }> = [];
  for (const [at, y] of rows) {
    if (typeof y !== 'number' || !Number.isFinite(y)) continue;
    const last = frames.at(-1);
    if (last && at - last.at < MERGE_MS) continue;
    frames.push({ at, y });
  }
  const steps = frames.slice(1).map((f, i) => {
    const d = f.y - frames[i]!.y;
    return { at: f.at, d, speed: Math.abs(d) / (f.at - frames[i]!.at) };
  });
  const out = new Set<string>();
  steps.forEach((s, i) => {
    if (Math.abs(s.d) < MIN_PX || i === 0) return;
    const prev = steps[i - 1]!;
    if (s.speed <= 2 * prev.speed) return;
    const next = steps[i + 1];
    const sameWay = prev.d === 0 || Math.sign(prev.d) === Math.sign(s.d);
    const turns = !!next && Math.abs(next.d) >= MIN_PX && Math.sign(next.d) === -Math.sign(s.d);
    // Undone at once: the next frame lands back within half the jump of where it started.
    const undone = turns && Math.abs(next!.d + s.d) < Math.abs(s.d) / 2;
    if (turns && (sameWay || undone)) {
      out.add(`${label}: pops ${Math.round(Math.abs(s.d))} px ahead at ${Math.round(s.at)} ms, then turns`);
      return;
    }
    const fastestOther = Math.max(0, ...steps.filter((_, j) => j !== i).map((o) => o.speed));
    if (s.speed > 2 * fastestOther) out.add(`${label}: jumps ${Math.round(Math.abs(s.d))} px in one frame at ${Math.round(s.at)} ms`);
  });
  return [...out].sort();
}

/** Injected into the page: samples `selector`'s vertical offset (transform plus translate) every frame for `ms`. */
export const INTERRUPT_SAMPLER = `window.__chTrace = (selector, ms) => new Promise((done) => {
  const rows = [];
  const t0 = performance.now();
  const frame = (ts) => {
    const el = document.querySelector(selector);
    let y = null;
    if (el) {
      const cs = getComputedStyle(el);
      const m = cs.transform && cs.transform !== 'none' ? new DOMMatrixReadOnly(cs.transform).m42 : 0;
      const parts = cs.translate && cs.translate !== 'none' ? cs.translate.split(' ') : [];
      const t = parts.length > 1 ? parseFloat(parts[1]) : 0;
      y = m + (Number.isFinite(t) ? t : 0);
    }
    rows.push([Math.round((ts - t0) * 10) / 10, y]);
    if (ts - t0 < ms) requestAnimationFrame(frame);
    else done(rows);
  };
  requestAnimationFrame(frame);
});`;
