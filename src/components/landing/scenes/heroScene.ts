'use client';

/**
 * ============================================================================
 * L1 · Hero scene — "establish the axis"
 * ----------------------------------------------------------------------------
 * The hero's job is not to be impressive on its own; it is to teach the reader
 * how the rest of the page moves. Everything below travels a corridor, so the
 * hero has to establish that a corridor exists.
 *
 * Two movements:
 *
 *   1. ARRIVAL (on load, not on scroll). The headline enters as masked LINES —
 *      each line translating up out of its own overflow-hidden box at full
 *      opacity. The subhead and CTA row follow on the house stagger. This is the
 *      "settle" verb, stated once, cleanly.
 *
 *   2. THE TEE SHOT (scroll-scrubbed). A flight arc draws from the horizon of
 *      the photograph down toward the page below. The arc is the page's spine:
 *      the corridor every later chapter travels. It draws ALONE: the ball
 *      that used to ride its head was removed at the owner's request
 *      (2026-11-27).
 *      Scrubbed, so the reader's own scroll is what hits the shot — the first
 *      and cheapest way to teach "this page responds to you".
 *
 * WHY NOT A FADE-UP. The existing hero animates a 14px translateY fade on a
 * 0.1/0.3/0.4s stagger — the most generic move that exists, spent on the most
 * valuable frame. The photograph stays (it is the one genuinely non-generic
 * asset on the page: a real course, real players, not a gradient or a floating
 * wordmark); what changes is its JOB — from decoration to ground plane.
 * ========================================================================== */

import { gsap } from '@/lib/motion/gsap/register';
import { DUR, EASE, STAGGER, SCRUB, DIST } from '@/lib/motion/gsap/tokens';
import { maskedLines, prepareDraw } from '@/lib/motion/gsap/primitives';
import { markAllAnimReady, unmarkAllAnimReady } from '@/lib/motion/anim-gate';
import type { SceneContext } from '@/lib/motion/gsap/useScene';

/**
 * WHEN THE ENTRANCE STARTS. Not when the timeline is built: that happens inside
 * the hydration commit, and GSAP's clock is the wall clock. Everything after this
 * scene in the same commit (every scene below it splitting text and measuring
 * for ScrollTrigger, the mock embeds sizing themselves) plus the first paint of
 * the hydrated page ran on that clock before a single frame of the entrance was
 * drawn. So the first frame anyone saw was already that far in, and the slower
 * the device the further: the headline arrived part risen, the photograph part
 * faded in, and a stall longer than the 0.68s entrance (a slow phone, with the
 * provider's `lagSmoothing(0)` letting the clock jump freely) showed it done.
 *
 * The timeline is built paused and played on the first STEADY ticker frame, one
 * whose gap from the last is an ordinary frame (30fps Low Power Mode included),
 * so frame one of the entrance is the first frame painted. Capped, so a device
 * that never settles still gets its entrance a moment later rather than never.
 */
const STEADY_FRAME_MS = 50;
const MAX_TICKS_BEFORE_START = 8;

/**
 * Hero roots whose entrance has already played through. `gsap.matchMedia`
 * re-runs this scene whenever the viewport crosses a breakpoint, which on an
 * iPad is every rotation: portrait is `tablet`, landscape `desktop`. Each re-run
 * re-split the headline and played the whole entrance again in front of the
 * reader, the copy dropping out of sight and rising back in. Once arrived, a
 * re-run renders the arrived hero instead. A real remount is a new element, so a
 * return visit still gets its entrance.
 */
const arrived = new WeakSet<HTMLElement>();

/** Stable hooks the component stamps; no brittle class selectors. */
export const HERO = {
  headline: '[data-hero="headline"]',
  sub: '[data-hero="sub"]',
  actions: '[data-hero="actions"]',
  plate: '[data-hero="plate"]',
  arc: '[data-hero="arc"]',
} as const;

export function heroScene({ root, reduced }: SceneContext): void | (() => void) {
  const q = gsap.utils.selector(root);
  const headline = q(HERO.headline)[0] as HTMLElement | undefined;
  const sub = q(HERO.sub)[0] as HTMLElement | undefined;
  const actions = q(HERO.actions)[0] as HTMLElement | undefined;
  const plate = q(HERO.plate)[0] as HTMLElement | undefined;

  // The hero ships TWO arc frames — a portrait one and a landscape one — because
  // the viewBox window a `slice` scale exposes depends on the aspect ratio, and
  // one path cannot sit inside both. Exactly one is rendered at any width, so
  // take the one that actually has a box: `q(...)[0]` would animate the hidden
  // portrait arc on desktop and leave the visible one blank.
  const rendered = (el: Element) => el.getClientRects().length > 0;
  const arcs = q(HERO.arc) as unknown as SVGPathElement[];
  const arc = arcs.find(rendered);

  // The first-paint entrance gate (lib/motion/anim-gate.ts) is hiding the four
  // arrival targets right now so the server's settled hero cannot be painted and
  // then torn back down in front of the reader. Whichever branch runs below, it
  // is this scene that owns their visibility from here on.
  const gated = [headline, sub, actions, plate];
  // The arcs too (landing.css): the server draws them in full, and this scene
  // parks the rendered one at zero length below. Released only once it is
  // parked; the unrendered frame has no box, so releasing it costs nothing.
  const gatedArcs: Element[] = arcs;

  // ── Reduced motion: everything settled, nothing scrubbed, arc fully drawn ──
  if (reduced) {
    if (arc) gsap.set(arc, { strokeDasharray: 'none', strokeDashoffset: 0, opacity: 1 });
    markAllAnimReady(gated);
    markAllAnimReady(gatedArcs);
    return () => {
      unmarkAllAnimReady(gated);
      unmarkAllAnimReady(gatedArcs);
    };
  }

  // ── 1. Arrival ────────────────────────────────────────────────────────────
  // Paused: started on a steady frame below (see STEADY_FRAME_MS), never here.
  const enter = gsap.timeline({
    defaults: { ease: EASE.glide },
    paused: true,
    onComplete: () => {
      arrived.add(root);
    },
  });

  // SplitText rewrites innerHTML, so its undo is returned as this scene's
  // cleanup (see SceneBody) rather than left to GSAP's own revert, which only
  // restores inline styles.
  let revertSplit: (() => void) | undefined;

  if (headline) {
    const split = maskedLines(headline);
    revertSplit = split.revert;
    enter.to(split.lines, { yPercent: 0, duration: DUR.long, stagger: STAGGER.step }, 0);
  }

  // Sub + actions are supporting detail, so they get the quiet version of the
  // same move rather than a competing idea.
  if (sub) {
    gsap.set(sub, { y: DIST.datum, opacity: 0 });
    enter.to(sub, { y: 0, opacity: 1, duration: DUR.medium }, 0.18);
  }
  if (actions) {
    gsap.set(actions, { y: DIST.datum, opacity: 0 });
    enter.to(actions, { y: 0, opacity: 1, duration: DUR.medium }, 0.28);
  }

  // The photograph is the ground plane: it arrives by settling, never by
  // sliding in from an edge.
  if (plate) {
    gsap.set(plate, { scale: 1.04, opacity: 0 });
    enter.to(plate, { scale: 1, opacity: 1, duration: DUR.long }, 0.06);
  }

  // Already arrived (a breakpoint re-run): straight to the arrived hero, inside
  // this same synchronous pass, so no hidden frame is ever painted.
  let startWhenSteady: ((time: number, deltaTime: number) => void) | undefined;
  if (arrived.has(root)) {
    enter.progress(1);
  } else {
    let ticks = 0;
    startWhenSteady = (_time, deltaTime) => {
      ticks += 1;
      if (deltaTime > STEADY_FRAME_MS && ticks < MAX_TICKS_BEFORE_START) return;
      if (startWhenSteady) gsap.ticker.remove(startWhenSteady);
      startWhenSteady = undefined;
      enter.play();
    };
    gsap.ticker.add(startWhenSteady);
  }

  // Headline split behind its masks, sub/actions/plate at opacity 0 — every
  // arrival target now carries its own hidden state, so the CSS gate can let go.
  // Released here rather than at the top of the scene: releasing before the
  // gsap.set calls above would expose one settled frame, which is the entire
  // bug this gate exists to prevent.
  markAllAnimReady(gated);

  /**
   * Undo BOTH things this scene owns: the SplitText rewrite, and the gate
   * release. The second matters as much as the first — `useScene`'s cleanup is
   * `mm.revert()`, which restores GSAP's inline styles and therefore leaves the
   * hero SETTLED AND VISIBLE. Re-gating here is what stops that settled frame
   * from being painted between a teardown and the next mount (StrictMode's
   * double-invoke in dev, and any real remount). A start still waiting for its
   * steady frame is dropped with it, or it would play a reverted timeline.
   */
  const cleanup = () => {
    if (startWhenSteady) gsap.ticker.remove(startWhenSteady);
    startWhenSteady = undefined;
    revertSplit?.();
    unmarkAllAnimReady(gated);
    unmarkAllAnimReady(gatedArcs);
  };

  // ── 2. The tee shot ───────────────────────────────────────────────────────
  if (!arc) {
    markAllAnimReady(gatedArcs);
    return cleanup;
  }

  const length = prepareDraw(arc);
  // Parked at zero length: from here the arc hides itself until scroll draws it.
  markAllAnimReady(gatedArcs);

  // One scrubbed proxy drives the stroke reveal. Nothing is measured during
  // scroll: the offset is computed off a value GSAP already has.
  const head = { progress: 0 };

  const shot = gsap.timeline({
    scrollTrigger: {
      trigger: root,
      start: 'top top',
      // The arc draws across the hero's own exit — by the time the next chapter
      // arrives the corridor exists and the page can travel down it.
      end: 'bottom top',
      scrub: SCRUB.smooth,
      invalidateOnRefresh: true,
    },
  });

  shot.to(
    head,
    {
      progress: 1,
      duration: 1,
      ease: EASE.none,
      onUpdate: () => {
        gsap.set(arc, { strokeDashoffset: length * (1 - head.progress) });
      },
    },
    0,
  );

  return cleanup;
}
