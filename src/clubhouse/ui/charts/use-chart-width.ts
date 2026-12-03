'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * The width a chart is drawn at, in CSS pixels, so its drawing units are pixels and its labels print at the type's real
 * size (the playbook's "figures draw at real pixels: measure the box, no viewBox text scaling"). Before the box is
 * measured (the server, a test with no ResizeObserver) the chart draws at `fallback`, its old fixed width, so the first
 * paint is the same drawing it always was, only scaled.
 *
 * Widths are whole pixels and a change under 2 px is ignored, so a scrollbar appearing does not redraw every chart.
 */
export function useChartWidth(fallback: number, { min = 200, max = 960 }: { min?: number; max?: number } = {}): [(el: Element | null) => void, number] {
  const [width, setWidth] = useState(fallback);
  const observer = useRef<ResizeObserver | null>(null);
  const ref = useCallback(
    (el: Element | null) => {
      observer.current?.disconnect();
      observer.current = null;
      if (!el || typeof ResizeObserver === 'undefined') return;
      const read = (w: number) => {
        if (!(w > 0)) return;
        const next = Math.round(Math.min(max, Math.max(min, w)));
        setWidth((prev) => (Math.abs(prev - next) < 2 ? prev : next));
      };
      read(el.getBoundingClientRect().width);
      observer.current = new ResizeObserver((entries) => {
        const entry = entries[entries.length - 1];
        if (entry) read(entry.contentRect.width);
      });
      observer.current.observe(el);
    },
    [min, max],
  );
  useEffect(() => () => observer.current?.disconnect(), []);
  return [ref, width];
}
