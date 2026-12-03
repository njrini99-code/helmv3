'use client';

import { AnimatePresence, m, useIsPresent } from 'motion/react';
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { CH_DUR, CH_EASE, chFade, chSpring } from '../lib/motion';
import { useChMotionMode, type ChMotionMode } from '../lib/reduced-motion';

/**
 * A content swap inside a fixed frame (owner, 2026-10-07: "super duper premium" motion). When `swapKey` changes the
 * old content leaves and the new arrives in the same place: `settle` crossfades with a 6px rise (a tab's panel, a
 * chart's mode, a window's figures); `slide` moves 12px in the direction of travel (a pager, the next hole). The
 * incoming copy fades in over base and travels on the settle spring (base, bounce 0.1; CH-1616), the outgoing fades
 * over the quick one, so the new content is always the one being read. First paint never animates
 * (`initial={false}`). Under Reduce Motion nothing travels: the two copies crossfade over the quick beat (180 ms,
 * MOTION-AND-VISUAL 3.11; owner, 2026-12-03, MO-15: it swapped at once before); Animations off swaps at once. The leaving
 * copy is hidden from assistive tech and focus while it fades. The frame takes the new content's height at once: no height
 * animates, so a swap never lays the page out per frame. What sits below the frame glides to its new place by a transform
 * (B7, FLIP on the base beat, as Calendar's change note does), so a taller or shorter swap moves the page smoothly instead
 * of jumping; `glideAfter` names an ancestor whose own following siblings glide too (a card's swap moves the sections
 * under its section, MO-15).
 */
export function Swap({
  swapKey,
  kind = 'settle',
  dir = 1,
  className,
  inline = false,
  glideAfter,
  children,
}: {
  swapKey: string | number;
  kind?: 'settle' | 'slide';
  /** `slide` only: 1 when moving forward (the next round, the next hole), -1 when moving back. */
  dir?: 1 | -1;
  className?: string;
  /** A figure inside a line of text (a stat's value): spans, laid out inline. */
  inline?: boolean;
  /** A selector for the nearest ancestor whose following siblings glide with the frame's own (Home's `.ch-hm-sec`). */
  glideAfter?: string;
  children: ReactNode;
}) {
  const mode = useChMotionMode();
  const reduced = mode !== 'full';
  const frame = useRef<HTMLElement | null>(null);
  const lastH = useRef<number | null>(null);
  const lastKey = useRef(swapKey);
  useLayoutEffect(() => {
    const el = frame.current;
    if (!el || inline) return;
    const h = el.getBoundingClientRect().height;
    const was = lastH.current;
    const changed = lastKey.current !== swapKey;
    lastH.current = h;
    lastKey.current = swapKey;
    if (!changed || was == null || reduced) return;
    const dy = was - h;
    if (Math.abs(dy) < 1) return;
    const host = glideAfter ? el.parentElement?.closest(glideAfter) : null;
    for (const start of host ? [el, host] : [el]) {
      for (let n = start.nextElementSibling; n; n = n.nextElementSibling) {
        if (!(n instanceof HTMLElement) || typeof n.animate !== 'function') continue;
        n.animate([{ transform: `translateY(${dy}px)` }, { transform: 'translateY(0)' }], { duration: CH_DUR.base * 1000, easing: `cubic-bezier(${CH_EASE.join(',')})` });
      }
    }
  }, [swapKey, inline, reduced, glideAfter]);
  const Frame = inline ? 'span' : 'div';
  const Item = inline ? m.span : m.div;
  return (
    <Frame ref={frame as never} className={'ch-swap' + (inline ? ' ch-swap--inline' : '') + (className ? ` ${className}` : '')}>
      <AnimatePresence mode="popLayout" initial={false} custom={dir}>
        <Item
          key={swapKey}
          className="ch-swap__item"
          custom={dir}
          variants={swapVariants(mode, kind)}
          initial="enter"
          animate="shown"
          exit="leave"
        >
          <Leaving inline={inline}>{children}</Leaving>
        </Item>
      </AnimatePresence>
    </Frame>
  );
}

/** The leaving copy keeps its pixels for the fade but drops out of the accessibility tree and focus order at once. */
function Leaving({ inline, children }: { inline: boolean; children: ReactNode }) {
  const present = useIsPresent();
  const Body = inline ? 'span' : 'div';
  return (
    <Body className="ch-swap__body" aria-hidden={present ? undefined : true} inert={!present}>
      {children}
    </Body>
  );
}

const IN = { ...chSpring('settle'), opacity: { duration: CH_DUR.base, ease: CH_EASE } };
const OUT = { duration: CH_DUR.quick, ease: CH_EASE };

// Transform strings, not framer's `x`/`y`: Motion hands them to the compositor (WAAPI), so a swap keeps moving while
// the new content renders (owner, 2026-10-15: "All transitions need fixed").
const SETTLE = {
  enter: { opacity: 0, transform: 'translate(0px, 6px)' },
  shown: { opacity: 1, transform: 'translate(0px, 0px)', transition: IN },
  leave: { opacity: 0, transform: 'translate(0px, -3px)', transition: OUT },
};

const SLIDE = {
  enter: (d: 1 | -1) => ({ opacity: 0, transform: `translate(${12 * d}px, 0px)` }),
  shown: { opacity: 1, transform: 'translate(0px, 0px)', transition: IN },
  leave: (d: 1 | -1) => ({ opacity: 0, transform: `translate(${-12 * d}px, 0px)`, transition: OUT }),
};

/** Reduce Motion (3.11): the copies crossfade over the quick beat on ease-out, in place. */
const FADE = {
  enter: { opacity: 0 },
  shown: { opacity: 1, transition: chFade('fade') },
  leave: { opacity: 0, transition: chFade('fade') },
};

const INSTANT = {
  enter: { opacity: 1 },
  shown: { opacity: 1, transition: { duration: 0 } },
  leave: { opacity: 0, transition: { duration: 0 } },
};

/** The move a swap makes, by the motion setting: travel with motion on, the 180 ms crossfade under Reduce Motion, at once with Animations off. */
export function swapVariants(mode: ChMotionMode, kind: 'settle' | 'slide') {
  return mode === 'off' ? INSTANT : mode === 'fade' ? FADE : kind === 'slide' ? SLIDE : SETTLE;
}
