'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
import { Button } from '@/components/ui/button';
import { getMarketingScroller } from '@/lib/motion/gsap/scroller-handle';
import { prefersReducedMotion, useScrollFrame } from './motion';

/**
 * Landing header — naked Helm wheel mark, one warm-glass nav lens
 * (GolfHelm / CoachHelm / Performance / Team), quiet Log in, single green
 * Request Demo. The lens tint deepens once the page scrolls past 40px.
 */

const NAV_ROUTES = [
  { label: 'About', href: '/about' },
  { label: 'Products', href: '/products' },
  { label: 'Pricing', href: '/pricing' },
];

const LENS_REST = {
  background:
    'linear-gradient(180deg, oklch(1 0 0 / 0.20), oklch(1 0 0 / 0.05)), color-mix(in srgb, var(--fw-color-surface) 52%, transparent)',
  boxShadow:
    'inset 0 1px 0 oklch(1 0 0 / 0.34), 0 1px 2px oklch(0.18 0.01 60 / 0.05), 0 12px 30px oklch(0.18 0.01 60 / 0.08)',
};

const LENS_SCROLLED = {
  background:
    'linear-gradient(180deg, oklch(1 0 0 / 0.24), oklch(1 0 0 / 0.07)), color-mix(in srgb, var(--fw-color-surface) 74%, transparent)',
  boxShadow:
    'inset 0 1px 0 oklch(1 0 0 / 0.5), 0 1px 2px oklch(0.18 0.01 60 / 0.08), 0 12px 34px oklch(0.18 0.01 60 / 0.12)',
};

export function scrollToHash(e: MouseEvent<HTMLAnchorElement>, hash: string) {
  const target = document.querySelector<HTMLElement>(hash);
  if (!target) return;
  e.preventDefault();
  // Through Lenis when it owns the page (/ and /products), never past it. A
  // native smooth `scrollIntoView` made "Explore GolfHelm" the one jump on the
  // page Lenis did not drive: Lenis only followed the browser's late scroll
  // events, so every scene along the way (capture, CoachHelm, the stats band)
  // was a frame behind the page it was riding on, and the jump used the
  // browser's curve instead of the page's own. Lenis honours the target's
  // `scroll-margin-top`, so it stops exactly where the native jump did. The
  // native path stays for /about and /pricing and for reduced motion, where
  // Lenis does not exist.
  const reduce = prefersReducedMotion();
  const scroller = getMarketingScroller();
  if (scroller && !reduce) scroller.scrollTo(target);
  else target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
  history.pushState(null, '', hash);
  // Native anchor jumps move sequential focus; a scripted scroll must too,
  // or keyboard users Tab straight back to where they came from.
  if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
  target.focus({ preventScroll: true });
}

interface LandingHeaderProps {
  onRequestDemo: (e: MouseEvent<HTMLButtonElement>) => void;
}

export function LandingHeader({ onRequestDemo }: LandingHeaderProps) {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  // Log in is the page's way in for everyone who has an account: asked for as the page loads, so the tap shows the
  // sign-in at once. Left to the links' own prefetch it came after three of the page's own links, and the tap waited on
  // the server and the sign-in's code (owner, 2026-10-16: "the transition to the log in page isn't great").
  const router = useRouter();
  useEffect(() => {
    router.prefetch('/golf/login');
  }, [router]);

  // Escape, outside-click and scroll lock — the open sheet had none of the
  // three (audit 2026-07-24, L-10). It could only be closed by hitting the
  // hamburger again, and the page kept scrolling underneath it.
  const menuRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    const onPointer = (e: PointerEvent) => {
      const t = e.target as Node | null;
      if (!t) return;
      // The toggle owns its own open/close; ignore clicks on it so this
      // handler doesn't immediately undo the button's toggle.
      if (menuRef.current?.contains(t)) return;
      if ((t as Element).closest?.('[aria-controls="landing-mobile-menu"]')) return;
      setMenuOpen(false);
    };
    // SCROLL LOCK — on the document element, never on <body>.
    //
    // This used to be `document.body.style.overflow = 'hidden'`, and it made
    // the menu unusable anywhere except the very top of the page. Reported as
    // "when I click the hamburger while scrolled it doesn't drop down"; what
    // actually happened is that it DID open, 2,000px above the viewport.
    //
    // Measured on production at scrollY 2200 (2026-07-29): with the body lock
    // applied the header's bounding box went to y = -2200 and the open menu to
    // y = -2014. Removing the lock, or moving it to the document element, both
    // hold the header at y = 0.
    //
    // The mechanism is written up in globals.css:173-188, which fixed this
    // exact class of bug in CSS and which this line then undid at runtime:
    // `overflow-x: hidden` forces overflow-y to compute to `auto`, turning the
    // element into a scroll container — so those rules deliberately use `clip`
    // instead, "so no scroll container is created and sticky works". Setting
    // the `overflow` SHORTHAND on body sets overflow-x too, re-creating the
    // scroll container that comment exists to prevent. `position: sticky`
    // resolves against its nearest scrolling ancestor, so the header stopped
    // sticking to the viewport and stuck to the top of body's scrollport — the
    // document top. At scrollY 0 that is the same place, which is exactly why
    // it looked fine at the top and only ever broke once scrolled.
    //
    // Locking the document element is correct because it IS the scroller here
    // (`document.scrollingElement === document.documentElement`, verified with
    // htmlScrollTop 2200 / bodyScrollTop 0), so no NEW scroll container is
    // introduced and stickiness is preserved.
    const scroller = getMarketingScroller();
    const root = document.documentElement;
    const prevOverflow = root.style.overflow;
    const prevGutter = root.style.scrollbarGutter;
    root.style.overflow = 'hidden';
    // Hiding the overflow also takes away a classic scrollbar (Windows, or a
    // Mac set to always show them), so the whole page slid sideways by its
    // width as the menu opened and back as it closed. A stable gutter keeps
    // that space while the lock holds; overlay scrollbars (iOS, macOS default)
    // have no gutter, so nothing changes there.
    root.style.scrollbarGutter = 'stable';
    // ...and overflow:hidden alone is not a lock while Lenis is mounted: it
    // scrolls programmatically, which the property does not block (measured —
    // a wheel gesture still went 2200 -> 2499). `/` and `/products` mount the
    // provider; `/about` and `/pricing` scroll natively and get `undefined`.
    scroller?.stop?.();
    // The sheet and its toggle exist only below `md`. Rotating an iPad to
    // landscape, or widening the window, with the menu open hid both and left
    // the lock on: a page that would not scroll, with nothing on screen to undo
    // it. Crossing `md` closes the menu, which releases the lock.
    const wide = window.matchMedia('(min-width: 768px)');
    const onWide = () => {
      if (wide.matches) setMenuOpen(false);
    };
    wide.addEventListener?.('change', onWide);
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      root.style.overflow = prevOverflow;
      root.style.scrollbarGutter = prevGutter;
      scroller?.start?.();
      wide.removeEventListener?.('change', onWide);
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [menuOpen]);
  const pathname = usePathname();
  // Off the landing page the section anchors navigate home; on it they
  // smooth-scroll in place.
  const onHome = pathname === '/';

  useScrollFrame(
    useCallback(() => {
      setScrolled(window.scrollY > 40);
    }, []),
  );

  const lens = scrolled ? LENS_SCROLLED : LENS_REST;
  const resetForRoute = (e: MouseEvent<HTMLAnchorElement>, href: string) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
      return;
    }

    // ALREADY ON THIS ROUTE — the active nav item used to be a dead button.
    // Three no-ops stacked up: this branch returned early, the provider's own
    // reset also bails on a same-pathname click (MarketingScrollProvider's
    // `destination.pathname === current.pathname` guard), and Next's <Link> to
    // the current route does nothing by design. Verified: clicking "Products"
    // on /products at scrollY 5000 left BOTH scrollY and pathname untouched.
    // At the top of the page that reads as fine — nothing needed to change —
    // which is why it only ever gets reported as "I can't click it when I'm
    // scrolled down". Take the reader back to the masthead instead, which is
    // what clicking the section you are already in is asking for.
    if (pathname === href) {
      e.preventDefault();
      // Through Lenis when it is running: it owns the scroll position on / and
      // /products, and a bare window.scrollTo would be a second writer.
      const scroller = getMarketingScroller();
      if (scroller) scroller.scrollTo(0);
      else {
        window.scrollTo({
          top: 0,
          left: 0,
          behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        });
      }
      return;
    }

    // `instant`: from 1024px up globals.css sets `scroll-behavior: smooth`, and
    // `auto` defers to it, which turned this reset into a glide up the page
    // while the next route loaded.
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  };

  return (
    <header className="pointer-events-auto sticky top-0 z-[100] isolate py-3.5">
      {/* Frosted bar — transparent while pinned over the hero, fades in once
          the page scrolls so sections passing underneath don't collide with
          the floating logo / Request Demo CTA (on mobile the nav lens is
          hidden, so without this the thesis copy read straight through the
          button). */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 transition-opacity duration-300 ${scrolled ? 'opacity-100' : 'opacity-0'}`}
        style={{
          background: 'color-mix(in srgb, var(--fw-color-canvas) 82%, transparent)',
          backdropFilter: 'blur(14px) saturate(1.1)',
          WebkitBackdropFilter: 'blur(14px) saturate(1.1)',
          borderBottom: '1px solid oklch(0.18 0.01 60 / 0.06)',
        }}
      />
      {/* Equal flex-1 side clusters keep the nav lens on the true page
          centerline — with flex-none sides the wider right cluster pushes
          the mx-auto lens visibly left of center. */}
      {/* min-w-0 on the brand cluster + a narrower gap below sm.
          At 320 the intrinsic widths (brand 91 + CTA 138 + burger 44 + gaps +
          padding = 353) exceeded the viewport, and because the CTA carries
          `whitespace-nowrap` the flex items OVERLAPPED instead of shrinking —
          the pill sat on top of the wordmark and captured its clicks
          (elementFromPoint over the "m" returned the button, audit L-03). */}
      <div className="relative mx-auto flex max-w-[1320px] items-center gap-2 px-[clamp(20px,4vw,64px)] sm:gap-5">
        <div className="flex min-w-0 flex-1 items-center overflow-hidden">
          <Link
            href="/#top"
            onClick={onHome ? (e) => scrollToHash(e, '#top') : undefined}
            className="flex items-center gap-[11px]"
            aria-label="Helm Sports Labs — home"
          >
            <Image src="/Helm-Logo-New-Main.png" alt="" width={34} height={34} className="block h-[34px] w-[34px]" />
            <span className="text-text-primary" style={{ fontWeight: 680, fontSize: 19, letterSpacing: '-0.02em' }}>
              Helm
            </span>
          </Link>
        </div>

        {/* Warm-glass nav lens */}
        <nav
          aria-label="Primary"
          className="hidden flex-none items-center gap-0.5 rounded-full border border-[oklch(1_0_0/0.5)] px-[7px] py-[5px] backdrop-blur-xl backdrop-saturate-[1.12] transition-[background,box-shadow] duration-200 md:flex"
          style={lens}
        >
          {NAV_ROUTES.map((route) => (
            <Link
              key={route.href}
              href={route.href}
              scroll
              onClick={(e) => resetForRoute(e, route.href)}
              // The active item was distinguished by colour alone, which says
              // nothing to a screen reader.
              aria-current={pathname === route.href ? 'page' : undefined}
              className={`rounded-full px-3.5 py-2 text-body-sm font-medium transition-colors hover:bg-[oklch(1_0_0/0.5)] hover:text-text-primary ${
                pathname === route.href ? 'text-text-primary' : 'text-text-secondary'
              }`}
            >
              {route.label}
            </Link>
          ))}
        </nav>

        <div className="flex flex-1 items-center justify-end gap-4">
          <Button
            variant="primary"
            size="sm"
            onClick={onRequestDemo}
            className="shrink-0 rounded-full bg-primary-700 px-3.5 text-[0.8125rem] font-semibold hover:bg-primary-800 sm:px-5 shadow-[0_1px_1px_oklch(0.35_0.08_150/0.4),0_2px_6px_oklch(0.35_0.08_150/0.25)]"
          >
            {/* "Demo" under sm — the full label is what pushed the row past the
                viewport at 320 (audit L-03). */}
            <span className="sm:hidden">Demo</span>
            <span className="hidden sm:inline">Request Demo</span>
          </Button>
          <Link
            href="/golf/login"
            className="hidden text-body-sm font-medium text-text-secondary transition-colors hover:text-text-primary sm:block"
          >
            Log in
          </Link>
          <Button
            variant="ghost"
            size="icon-sm"
            className="rounded-full md:hidden"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
            aria-controls="landing-mobile-menu"
            onClick={() => setMenuOpen((v) => !v)}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              {menuOpen ? <path d="M18 6L6 18M6 6l12 12" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
          </Button>
        </div>
      </div>

      {/* Mobile menu sheet — stays mounted (hidden) so aria-controls always
          references a real element */}
      <div
        id="landing-mobile-menu"
        ref={menuRef}
        hidden={!menuOpen}
        className="absolute inset-x-4 top-full mt-2 rounded-3xl border border-[oklch(1_0_0/0.5)] p-2 backdrop-blur-xl md:hidden"
        style={LENS_SCROLLED}
      >
          <nav aria-label="Primary mobile" className="flex flex-col">
            {NAV_ROUTES.map((route) => (
              <Link
                key={route.href}
                href={route.href}
                onClick={(e) => {
                  resetForRoute(e, route.href);
                  setMenuOpen(false);
                }}
                aria-current={pathname === route.href ? 'page' : undefined}
                className="rounded-2xl px-4 py-3 text-body font-medium text-text-primary transition-colors hover:bg-[oklch(1_0_0/0.5)]"
              >
                {route.label}
              </Link>
            ))}
            {/* text-primary, matching the rows above: at text-secondary this
                read as a disabled item rather than the sign-in route
                (audit 2026-07-24, L-11). */}
            {/* A plain tap leaves the menu open: the sign in replaces the page under it. Closed first, the bare landing
                page showed for a frame or more, its scroll lock released, before the sign in drew (front door glitch
                pass, 2026-11-29). A new-tab click still closes it, since this page stays. */}
            <Link
              href="/golf/login"
              onClick={(e) => {
                if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) setMenuOpen(false);
              }}
              className="rounded-2xl px-4 py-3 text-body font-medium text-text-primary transition-colors hover:bg-[oklch(1_0_0/0.5)]"
            >
              Log in
            </Link>
          </nav>
      </div>
    </header>
  );
}
