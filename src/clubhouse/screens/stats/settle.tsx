'use client';

import type { CSSProperties, ReactNode } from 'react';
import { useArcMove, useChipSettle, useLastPointPop } from './earned';

/**
 * The earned-change leaves a server-drawn chart can hold (motion audit 2026-12-03, Lane 3): Team Stats' tape is drawn on the
 * server, so the parts that move on a real change are these small client pieces. Each shows its final value on first paint
 * and moves only when it changes after mount (`earned.ts`).
 */

/** W3: a change chip that settles (4 px and a fade over the base beat) when what it says changes. */
export function Settle({ said, direction, className, children }: { said: string; direction: 'up' | 'down' | 'flat'; className?: string; children: ReactNode }) {
  const ref = useChipSettle<HTMLSpanElement>(said, direction);
  return (
    <span ref={ref} className={className}>
      {children}
    </span>
  );
}

/** W5: a dial's arc of `pct` (0 to 100) around a circle of radius `r` at (`c`, `c`), moving to a new value over the marks beat. */
export function DialArc({ pct, r, c, className }: { pct: number; r: number; c: number; className?: string }) {
  const C = 2 * Math.PI * r;
  const dash = (v: number) => `${(Math.max(0, Math.min(100, v)) / 100) * C} ${C}`;
  const ref = useArcMove<SVGCircleElement>(pct, dash);
  return <circle ref={ref} cx={c} cy={c} r={r} className={className} strokeDasharray={dash(pct)} transform={`rotate(-90 ${c} ${c})`} />;
}

/** W8: a sparkline's last point, which scales 0.6 to 1 once when the data under it changes (`at` names where it is). */
export function LastPoint({ at, className, style }: { at: string; className?: string; style?: CSSProperties }) {
  const ref = useLastPointPop<HTMLElement>(at);
  return <i ref={ref} className={className} style={style} />;
}
