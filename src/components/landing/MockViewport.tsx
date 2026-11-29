'use client';

import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { GLASS_BEZEL } from './glass';

/**
 * Mobile presentation for the fixed-width product mockups: fit the WHOLE
 * surface to the phone width (no horizontal scroll), via a transform-scale
 * embed. Desktop uses <ScaledEmbed> (fit-to-frame) instead.
 */

/** Layout effect on the client, a no-op on the server (same idiom as motion.tsx). */
const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

interface FitEmbedProps {
  designWidth: number;
  ariaLabel: string;
  className?: string;
  children: ReactNode;
}

/**
 * Fit-to-width embed for the fixed-width mockups — the WHOLE surface shows,
 * scaled down to the container, no horizontal scroll (Nick: "shouldn't have to
 * scroll, it should just be smaller").
 *
 * Uses `transform: scale()`, NOT CSS `zoom`. `zoom` at small factors (~0.3 on a
 * phone) mis-lays-out text in Chromium/Edge — glyphs land on top of each other
 * and avatars spill their box (the "DC doesn't fit, words are overwritten" bug).
 * A transform keeps the mock's real 1280px layout intact and only scales the
 * painted result; we reserve the scaled height on the wrapper so there's no
 * dead space or clipping.
 */
export function FitEmbed({ designWidth, ariaLabel, className, children }: FitEmbedProps) {
  const outerRef = useRef<HTMLDivElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);

  // Sized BEFORE paint, in the hydration pass itself. As a passive effect the
  // hydrated page was painted at least once more with each phone mock at its
  // full, unscaled height (its desktop-width layout, several times its fitted
  // height) before it shrank. Worse, the scenes measured that wrong page:
  // ScrollTrigger works out its starts and ends during the same hydration pass,
  // so the stats band's end and the closing pin's start were placed against
  // mocks that were about to lose most of their height, until the provider's
  // next refresh. (The server's own first paint is still unscaled: the scale
  // needs the column's width, which only the client has.)
  useIsoLayoutEffect(() => {
    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer || !inner) return;
    const apply = () => {
      const w = outer.clientWidth;
      if (!w) return;
      const scale = w / designWidth;
      inner.style.transform = `scale(${scale})`;
      // transform() doesn't shrink the layout box, so reserve the scaled
      // height explicitly — the frame ends up exactly as tall as the visible
      // mock (offsetHeight is the untransformed 1280px-wide layout height).
      outer.style.height = `${inner.offsetHeight * scale}px`;
    };
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(outer);
    ro.observe(inner);
    return () => ro.disconnect();
  }, [designWidth]);

  return (
    <div role="img" aria-label={ariaLabel} className={className}>
      <div className="rounded-2xl p-1" style={GLASS_BEZEL}>
        <div ref={outerRef} className="relative overflow-hidden rounded-xl bg-surface">
          <div ref={innerRef} aria-hidden="true" style={{ width: designWidth, transformOrigin: 'top left' }}>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
