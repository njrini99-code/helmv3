'use client';

import { useEffect, useRef, useState, type PointerEvent } from 'react';

/** CAL-8: a drawn window, in decimal hours of the team's day. */
export interface ChDraw {
  date: string;
  start: number;
  end: number;
}

/** The quarter hour moves snap to (use-time-drag), and the travel a press needs before it is a drag, not a click. */
const STEP = 0.25;
const THRESHOLD_PX = 6;

export const snapQuarter = (h: number) => Math.round(h / STEP) * STEP;

/**
 * CAL-8: the window a press at `fromHour` dragged to `toHour` covers, snapped to 15 minutes and at least 15 minutes long,
 * inside the grid's hours. Dragging up from the press draws upwards.
 */
export function drawnWindow(fromHour: number, toHour: number, bounds: { from: number; to: number }): [number, number] {
  const clamp = (h: number) => Math.min(bounds.to, Math.max(bounds.from, h));
  const a = clamp(Math.floor(fromHour / STEP) * STEP);
  const b = clamp(snapQuarter(toHour));
  const lo = Math.min(a, b);
  const hi = Math.max(a, b, lo + STEP);
  return [lo, Math.min(bounds.to, hi)];
}

/**
 * CAL-8, the coach's desk: press on empty time in a day's column and drag down to draw a new event's window; letting go
 * hands it to `onDraw`, which opens the New event editor with it (nothing is written there until Publish). A press that
 * doesn't travel `THRESHOLD_PX` is a plain click and keeps its job. Escape cancels mid-drag. Mouse and pen only: touch
 * at the desk size keeps today's behaviour, and a press on an event, a class or a control is theirs.
 */
export function useDrawCreate({ hourPx, bounds, onDraw }: { hourPx: number; bounds: { from: number; to: number }; onDraw?: (d: ChDraw) => void }) {
  const [draw, setDraw] = useState<ChDraw | null>(null);
  const drawn = useRef<ChDraw | null>(null);
  const press = useRef<{ date: string; top: number; y0: number; hour0: number; id: number; on: boolean } | null>(null);
  const latest = useRef({ bounds, hourPx, onDraw });
  useEffect(() => {
    latest.current = { bounds, hourPx, onDraw };
  });

  useEffect(() => {
    if (!draw) return;
    const key = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      press.current = null;
      drawn.current = null;
      setDraw(null);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [draw]);

  const onPointerDown = (date: string) => (ev: PointerEvent<HTMLElement>) => {
    if (!latest.current.onDraw || ev.button !== 0 || ev.pointerType === 'touch') return;
    const target = ev.target as HTMLElement;
    if (target.closest('.ch-ev, .ch-cls, .ch-ev-bar, button, a, [role="button"]')) return;
    const top = ev.currentTarget.getBoundingClientRect().top;
    const hour0 = latest.current.bounds.from + (ev.clientY - top) / latest.current.hourPx;
    press.current = { date, top, y0: ev.clientY, hour0, id: ev.pointerId, on: false };
    ev.currentTarget.setPointerCapture?.(ev.pointerId);
  };

  const onPointerMove = (ev: PointerEvent<HTMLElement>) => {
    const p = press.current;
    if (!p || ev.pointerId !== p.id) return;
    if (!p.on && Math.abs(ev.clientY - p.y0) < THRESHOLD_PX) return;
    p.on = true;
    const { bounds: b, hourPx: px } = latest.current;
    const [start, end] = drawnWindow(p.hour0, b.from + (ev.clientY - p.top) / px, b);
    const d = drawn.current;
    if (d && d.date === p.date && d.start === start && d.end === end) return;
    drawn.current = { date: p.date, start, end };
    setDraw(drawn.current);
  };

  const finish = (ev: PointerEvent<HTMLElement>, cancel: boolean) => {
    const p = press.current;
    if (!p || ev.pointerId !== p.id) return;
    press.current = null;
    ev.currentTarget.releasePointerCapture?.(ev.pointerId);
    const d = drawn.current;
    drawn.current = null;
    setDraw(null);
    if (d && p.on && !cancel) latest.current.onDraw?.(d);
  };

  return {
    draw,
    bind: (date: string) => ({
      onPointerDown: onPointerDown(date),
      onPointerMove,
      onPointerUp: (ev: PointerEvent<HTMLElement>) => finish(ev, false),
      onPointerCancel: (ev: PointerEvent<HTMLElement>) => finish(ev, true),
    }),
  };
}
