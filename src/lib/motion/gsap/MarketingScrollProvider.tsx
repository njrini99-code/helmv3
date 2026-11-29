'use client';

/**
 * ============================================================================
 * MarketingScrollProvider — ONE scroll loop for / and /products
 * ----------------------------------------------------------------------------
 * Lenis drives smooth scrolling; GSAP's ticker drives Lenis; ScrollTrigger is
 * told to read scroll position FROM Lenis. That is the whole integration, and
 * getting it wrong in either direction is the classic failure mode:
 *
 *   • Lenis on its own `requestAnimationFrame` loop + GSAP on its ticker =
 *     TWO loops racing each other. Scrubbed timelines judder because they
 *     sample a scroll position that was written by a different frame.
 *   • ScrollTrigger reading `window.scrollY` while Lenis owns the scroll =
 *     triggers fire against the raw wheel position rather than the smoothed
 *     one, so pins detach from the content they pin.
 *
 * So: `gsap.ticker.add` runs Lenis (ticker time is seconds, Lenis wants ms),
 * `lenis.on('scroll', ScrollTrigger.update)` feeds it forward, and
 * `lagSmoothing(0)` stops GSAP from swallowing frames after a long task —
 * without it, returning to a background tab jumps the scrub.
 *
 * WHY THIS IS NOT `useSmoothScroll`. The existing shared hook
 * (src/hooks/useSmoothScroll.ts) is mounted by the GOLF DASHBOARD via
 * SmoothScrollMount, and by /privacy and /terms. Rewiring it to GSAP's ticker
 * would hand every dashboard route a GSAP-driven RAF for no reason, and would
 * couple app scrolling to a marketing-only dependency. This provider is
 * additive and marketing-only; the shared hook is untouched.
 *
 * REDUCED MOTION: Lenis is not instantiated at all — native scrolling, which is
 * both the accessible behaviour and what the brief requires ("Disable Lenis").
 * ScrollTrigger still works; individual scenes render their end state.
 *
 * TOUCH: `syncTouch` stays OFF. Hijacking touch scrolling on a phone to run it
 * through a JS interpolator is the single most common way a "premium" scroll
 * experience becomes unusable — native momentum is already smooth on iOS.
 * Lenis here smooths the WHEEL only; ScrollTrigger still drives every scene on
 * touch, reading native scroll.
 * ========================================================================== */

import { useEffect, useLayoutEffect } from 'react';
import Lenis from 'lenis';
import { gsap, ScrollTrigger } from './register';
import { setMarketingScroller } from './scroller-handle';
import { beginExternalScrollFrame, pumpScrollFrame } from '@/components/landing/motion';

export interface MarketingScrollProviderProps {
  /** Smooth-scroll same-page hash links through Lenis (Products has anchors). */
  anchors?: boolean;
}

const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

function hashTarget(hash: string): HTMLElement | null {
  if (!hash || hash === '#') return null;
  return document.getElementById(decodeURIComponent(hash.replace(/^#/, '')));
}

const ANCHOR_OFFSET = -80;

/**
 * Where an anchor jump through Lenis should stop. Lenis's `scrollTo(element)`
 * already subtracts the target's own `scroll-margin-top`, so adding -80 on top
 * of a section's `scroll-mt-[90px]` stopped it 170px down, where the browser's
 * own jump (the hero's "Explore GolfHelm", Next's hash navigation) stops it at
 * 90: a cold `/#golfhelm` load then corrected itself 80px in the first frame.
 * The fixed offset is kept only for a target that declares no margin of its own.
 */
export function anchorOffset(el: HTMLElement): number {
  const margin = Number.parseFloat(getComputedStyle(el).scrollMarginTop);
  return Number.isFinite(margin) && margin !== 0 ? 0 : ANCHOR_OFFSET;
}

/**
 * Has any earlier mount of this provider run in this document? The first one is
 * the hydration of whatever page the visitor loaded; later ones are client-side
 * route changes. Module state on purpose: it must outlive the component.
 */
let mountedInThisDocument = false;

/**
 * A fresh load of THIS page: the document's own navigation was a plain
 * `navigate` (not a reload, not back/forward) to the path now on screen. A
 * browser never restores a scroll position on such a load, so a page that is
 * already scrolled when it hydrates was scrolled by the reader.
 */
function freshLoadOfThisPage(): boolean {
  if (mountedInThisDocument) return false;
  const entry = performance.getEntriesByType?.('navigation')?.[0] as PerformanceNavigationTiming | undefined;
  if (!entry || entry.type !== 'navigate') return false;
  try {
    return new URL(entry.name).pathname === window.location.pathname;
  } catch {
    return false;
  }
}

/** Input that means the reader is moving the page themselves. */
const READER_INPUT = ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const;

export function MarketingScrollProvider({ anchors = false }: MarketingScrollProviderProps) {
  // Next's automatic scroll hand-off can preserve the previous document
  // position when both routes share sticky marketing chrome. That made a click
  // from low on `/` render `/products` at the same ~7,000px offset, which read
  // as a dead link and also initialized every product scene against the wrong
  // part of the page. Reset before paint; real hash routes still own their
  // target and are deliberately left alone.
  useIsoLayoutEffect(() => {
    if (typeof window === 'undefined') return;
    const freshLoad = freshLoadOfThisPage();
    mountedInThisDocument = true;
    if (window.location.hash) return;

    // Browsers may apply their saved position *after* React's layout effects
    // during a reload. Manual restoration plus two paint-boundary resets keeps
    // a direct `/products` load at its masthead instead of snapping back to the
    // previous page-bottom position a frame later.
    window.history.scrollRestoration = 'manual';

    // A fresh load of this page has no saved position to fight, so any scroll
    // at hydration is the reader's own: on a phone people start scrolling
    // while the page is still loading, and this reset snapped them back to the
    // hero the moment it hydrated, a second or more in.
    if (freshLoad) return;

    // The late resets below wait for the browser, not for the reader. Once the
    // reader has scrolled, a reset is a yank: `pageshow` follows `load`, which
    // on a phone can land seconds after hydration (analytics and images
    // still coming in), and it threw a reader who had begun to read back to the
    // top. On a return from the back/forward cache it threw them off the place
    // they came back to.
    let readerMoved = false;
    const onReaderInput = () => {
      readerMoved = true;
    };
    READER_INPUT.forEach((type) => window.addEventListener(type, onReaderInput, { capture: true, passive: true }));

    // `instant`, not `auto`: from 1024px up globals.css sets
    // `scroll-behavior: smooth` on <html>, and `auto` defers to it, so a reset
    // there was a visible glide up the whole page rather than a reset.
    const reset = () => {
      if (readerMoved) return;
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    };
    reset();
    let secondFrame = 0;
    const firstFrame = requestAnimationFrame(() => {
      reset();
      secondFrame = requestAnimationFrame(reset);
    });
    window.addEventListener('pageshow', reset);

    return () => {
      cancelAnimationFrame(firstFrame);
      cancelAnimationFrame(secondFrame);
      window.removeEventListener('pageshow', reset);
      READER_INPUT.forEach((type) => window.removeEventListener(type, onReaderInput, { capture: true }));
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const scrollDriver: { current?: Lenis } = {};

    // Reset as soon as an ordinary cross-page marketing link is activated,
    // before Next swaps the route. This prevents the outgoing Lenis target from
    // repainting the old scroll position during the transition. Hash links stay
    // on the anchor path below, and modified/new-tab clicks keep native browser
    // behaviour.
    const onRouteClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = (e.target as HTMLElement | null)?.closest('a[href]') as HTMLAnchorElement | null;
      if (!link || link.target === '_blank' || link.hasAttribute('download')) return;

      const destination = new URL(link.href, window.location.href);
      const current = new URL(window.location.href);
      if (
        destination.origin !== current.origin ||
        destination.hash ||
        (destination.pathname === current.pathname && destination.search === current.search)
      ) {
        return;
      }

      scrollDriver.current?.stop();
      // Into the app (Log in, Sign up, the demo): its pages draw their own fixed, full-screen frame, so the scroll position
      // under them never shows. Resetting here jumped the landing back to its hero for as long as the sign in took to
      // load: on a phone, a tap on the closing section's Log in showed the top of the page for 0.8s, then the sign in
      // (WebKit film, 2026-11-12; owner: "landing > sign in glitchy"). Lenis is stopped, so it repaints nothing either.
      if (destination.pathname.startsWith('/golf/')) return;
      scrollDriver.current?.scrollTo(0, { immediate: true, force: true });
      // `instant`: see the reset above; `auto` is a glide from 1024px up.
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    };
    document.addEventListener('click', onRouteClick, true);

    // Reduced motion: no Lenis at all. Scenes still mount (they render their
    // settled end state), scrolling is native, nothing is interpolated.
    if (prefersReducedMotion) {
      const nativeRefreshId = requestAnimationFrame(() => {
        ScrollTrigger.refresh();
        hashTarget(window.location.hash)?.scrollIntoView();
      });
      const onNativeHashChange = () => hashTarget(window.location.hash)?.scrollIntoView();
      window.addEventListener('hashchange', onNativeHashChange);
      return () => {
        cancelAnimationFrame(nativeRefreshId);
        window.removeEventListener('hashchange', onNativeHashChange);
        document.removeEventListener('click', onRouteClick, true);
      };
    }

    const lenis = new Lenis({
      // Matches the shared hook's feel so /privacy, /about and the marketing
      // pages scroll identically — an expo-out in the same family as the house
      // curve, rather than a second, competing scroll personality.
      duration: 0.72,
      easing: (t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      // See the module doc: never interpolate touch.
      syncTouch: false,
      touchMultiplier: 1,
      prevent: (node: HTMLElement) => {
        if (node.closest('[data-lenis-prevent]')) return true;
        // Modals and popovers own their own scroll container.
        return !!node.closest('[role="dialog"], [data-radix-popper-content-wrapper]');
      },
    });
    scrollDriver.current = lenis;
    // Publish the owner so chrome that needs to MOVE the page (the header's
    // active nav item) goes through Lenis instead of racing it.
    setMarketingScroller(lenis);

    // The legacy motion.tsx loop is the THIRD scroll loop on this page, and
    // until now it was still reading the raw native `scroll` event — arriving
    // after the frame Lenis painted, and coalesced by the browser on top of
    // that. Its subscribers (the dashboard settle, the team assembly, parallax,
    // the header's scrolled flag) updated on 54% of the frames the scroll
    // actually moved, so they stepped while the page glided. Claim that loop
    // and drive it from the callback below instead.
    const releaseExternalFrame = beginExternalScrollFrame();

    // 1. Lenis publishes scroll → ScrollTrigger recomputes. Without this,
    //    ScrollTrigger samples window.scrollY on its own schedule and drifts
    //    from the interpolated position Lenis is actually painting.
    //    `pumpScrollFrame` rides along in the SAME callback, so motion.tsx's
    //    subscribers read the position Lenis just wrote rather than the last
    //    one the browser got round to announcing.
    const onLenisScroll = () => {
      ScrollTrigger.update();
      pumpScrollFrame();
    };
    lenis.on('scroll', onLenisScroll);

    // 2. GSAP's ticker drives Lenis — ONE loop, not two. Ticker time arrives in
    //    seconds; Lenis.raf expects milliseconds.
    const tick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);

    // 3. GSAP's lag smoothing drops "catch-up" frames after a long task, which
    //    on a scrubbed timeline reads as the animation teleporting. Off.
    gsap.ticker.lagSmoothing(0);

    // Anchor links routed through Lenis so in-page jumps inherit the same
    // interpolation instead of fighting it with native smooth scroll.
    let onAnchorClick: ((e: MouseEvent) => void) | undefined;
    let onHashChange: (() => void) | undefined;
    if (anchors) {
      onAnchorClick = (e: MouseEvent) => {
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        const link = (e.target as HTMLElement | null)?.closest('a[href^="#"]') as HTMLAnchorElement | null;
        if (!link) return;
        const raw = link.getAttribute('href');
        if (!raw || raw === '#') return;
        const el = hashTarget(raw);
        if (!el) return;
        e.preventDefault();
        lenis.scrollTo(el, { offset: anchorOffset(el) });
      };
      document.addEventListener('click', onAnchorClick);

      onHashChange = () => {
        const el = hashTarget(window.location.hash);
        if (el) lenis.scrollTo(el, { offset: anchorOffset(el) });
      };
      window.addEventListener('hashchange', onHashChange);
    }

    // Scenes are registered by child components; once they have all mounted the
    // pin spacing needs one recompute. A rAF is enough — layout is settled by
    // the next frame and this avoids a resize-observer feedback loop.
    const refreshId = requestAnimationFrame(() => {
      ScrollTrigger.refresh();
      const el = hashTarget(window.location.hash);
      if (el) lenis.scrollTo(el, { offset: anchorOffset(el), immediate: true });
    });

    return () => {
      cancelAnimationFrame(refreshId);
      document.removeEventListener('click', onRouteClick, true);
      if (onAnchorClick) document.removeEventListener('click', onAnchorClick);
      if (onHashChange) window.removeEventListener('hashchange', onHashChange);
      lenis.off('scroll', onLenisScroll);
      // Hand the shared frame loop back to its native scroll listener BEFORE
      // Lenis goes away, or nothing drives it on the next page.
      releaseExternalFrame();
      setMarketingScroller(undefined);
      gsap.ticker.remove(tick);
      gsap.ticker.lagSmoothing(500, 33); // restore GSAP's documented default
      lenis.stop();
      lenis.destroy();
      scrollDriver.current = undefined;
    };
  }, [anchors]);

  return null;
}
