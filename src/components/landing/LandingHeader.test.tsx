// =============================================================================
// LandingHeader — the mobile menu's scroll lock must not unstick the header.
//
// WHY THIS EXISTS. Reported 2026-07-29: "when I click the hamburger, if I'm
// scrolled, it still does not drop down. Only if I'm at the top."
//
// The menu was opening correctly every time. What broke was WHERE. The lock
// was `document.body.style.overflow = 'hidden'`, and the `overflow` shorthand
// sets overflow-x as well — which, per the comment already in
// globals.css:173-188, "forces overflow-y to compute to `auto`, turning
// <html>/<body> into a scroll container". `position: sticky` resolves against
// its nearest scrolling ancestor, so the header stopped sticking to the
// viewport and stuck to the top of body's scrollport instead: the document
// top. Measured on production at scrollY 2200 — header at y = -2200, the open
// menu at y = -2014, both far above the fold. At scrollY 0 the document top
// and the viewport top are the same place, which is precisely why it worked
// at the top and nowhere else.
//
// jsdom cannot lay out `position: sticky`, so this suite does not try to
// assert geometry — that was measured in a real browser. It pins the two
// decisions that geometry depends on, which is what a future edit would get
// wrong:
//
//   1. the lock goes on the document element, NEVER on <body>
//   2. Lenis is actually stopped, because `overflow: hidden` does not stop it
//      (measured: with the document element locked, a wheel gesture still
//      moved the page from scrollY 2200 to 2499)
//
// =============================================================================

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@/test/utils';
import { LandingHeader, scrollToHash } from './LandingHeader';
import { setMarketingScroller } from '@/lib/motion/gsap/scroller-handle';

vi.mock('next/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

/** A matchMedia whose answers a test controls. The setup file keeps a test's own implementation, so reset it after. */
function mockMatchMedia(matches: (query: string) => boolean, onChange?: (query: string, cb: () => void) => void) {
  vi.mocked(window.matchMedia).mockImplementation((query: string) => ({
    get matches() {
      return matches(query);
    },
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn((type: string, cb: () => void) => {
      if (type === 'change') onChange?.(query, cb);
    }),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}

function openMenu() {
  fireEvent.click(screen.getByRole('button', { name: /open menu/i }));
}

function closeMenu() {
  fireEvent.click(screen.getByRole('button', { name: /close menu/i }));
}

beforeEach(() => {
  document.body.style.overflow = '';
  document.documentElement.style.overflow = '';
});

afterEach(() => {
  setMarketingScroller(undefined);
  document.body.style.overflow = '';
  document.documentElement.style.overflow = '';
  document.documentElement.style.scrollbarGutter = '';
  mockMatchMedia(() => false);
});

describe('LandingHeader mobile menu — scroll lock', () => {
  it('locks the document element, and leaves <body> alone', () => {
    render(<LandingHeader onRequestDemo={vi.fn()} />);
    openMenu();

    expect(document.documentElement.style.overflow).toBe('hidden');

    // The actual regression. A body lock creates a second scroll container and
    // sends the sticky header to the top of the document.
    expect(
      document.body.style.overflow,
      'The mobile-menu scroll lock is back on <body>. The `overflow` shorthand ' +
        'sets overflow-x too, which turns <body> into a scroll container and ' +
        'breaks `position: sticky` on the header — the menu then opens above ' +
        'the viewport and reads as "the hamburger does nothing when scrolled". ' +
        'Lock document.documentElement instead. See globals.css:173-188.',
    ).not.toBe('hidden');
  });

  it('restores the previous overflow when the menu closes', () => {
    render(<LandingHeader onRequestDemo={vi.fn()} />);
    openMenu();
    expect(document.documentElement.style.overflow).toBe('hidden');

    closeMenu();
    expect(document.documentElement.style.overflow).toBe('');
  });

  it('stops and restarts the smooth scroller while open', () => {
    // Lenis owns the scroll position on `/` and `/products` and moves the page
    // with programmatic scrollTo, which overflow:hidden does not block. If this
    // stops being called the lock silently becomes decorative on exactly the
    // two pages that matter most.
    const stop = vi.fn();
    const start = vi.fn();
    setMarketingScroller({ scrollTo: vi.fn(), stop, start });

    render(<LandingHeader onRequestDemo={vi.fn()} />);
    openMenu();
    expect(stop).toHaveBeenCalledTimes(1);
    expect(start).not.toHaveBeenCalled();

    closeMenu();
    expect(start).toHaveBeenCalledTimes(1);
  });

  it('does not throw when no scroller is registered', () => {
    // /about and /pricing never mount the provider — getMarketingScroller()
    // returns undefined there and the optional calls must no-op, not crash the
    // whole header.
    setMarketingScroller(undefined);
    render(<LandingHeader onRequestDemo={vi.fn()} />);
    expect(() => openMenu()).not.toThrow();
    expect(document.documentElement.style.overflow).toBe('hidden');
  });

  it('actually opens the menu (non-vacuity)', () => {
    // Every assertion above would pass if the button silently did nothing.
    render(<LandingHeader onRequestDemo={vi.fn()} />);
    const menu = document.getElementById('landing-mobile-menu');
    expect(menu).not.toBeNull();
    expect(menu!.hasAttribute('hidden')).toBe(true);

    openMenu();
    expect(menu!.hasAttribute('hidden')).toBe(false);
    expect(screen.getByRole('button', { name: /close menu/i })).toBeTruthy();
  });
});

describe('LandingHeader mobile menu — no stuck lock, no sideways shift', () => {
  it('keeps the scrollbar gutter while locked, so a classic scrollbar does not slide the page sideways', () => {
    document.documentElement.style.scrollbarGutter = 'auto';
    render(<LandingHeader onRequestDemo={vi.fn()} />);
    openMenu();
    expect(document.documentElement.style.scrollbarGutter).toBe('stable');

    closeMenu();
    expect(document.documentElement.style.scrollbarGutter).toBe('auto');
  });

  it('closes, and so unlocks, when the viewport crosses md with the menu open (iPad rotation)', () => {
    // The sheet and its toggle are hidden from md up: left open across the
    // breakpoint, the page stayed locked with nothing on screen to undo it.
    const listeners: Array<() => void> = [];
    let wide = false;
    mockMatchMedia(
      (query) => (query === '(min-width: 768px)' ? wide : false),
      (query, cb) => {
        if (query === '(min-width: 768px)') listeners.push(cb);
      },
    );
    const start = vi.fn();
    setMarketingScroller({ scrollTo: vi.fn(), stop: vi.fn(), start });

    render(<LandingHeader onRequestDemo={vi.fn()} />);
    openMenu();
    expect(document.documentElement.style.overflow).toBe('hidden');
    expect(listeners.length).toBeGreaterThan(0);

    wide = true;
    act(() => listeners.forEach((cb) => cb()));

    expect(document.getElementById('landing-mobile-menu')!.hasAttribute('hidden')).toBe(true);
    expect(document.documentElement.style.overflow).toBe('');
    expect(start).toHaveBeenCalledTimes(1);
  });
});

describe('scrollToHash — in-page jumps ride the page’s own scroller', () => {
  function clickEvent() {
    return { preventDefault: vi.fn() } as unknown as Parameters<typeof scrollToHash>[0];
  }

  it('goes through Lenis when it owns the page, so every scene moves with it', () => {
    const target = document.createElement('section');
    target.id = 'golfhelm';
    target.scrollIntoView = vi.fn();
    document.body.appendChild(target);
    const scrollTo = vi.fn();
    setMarketingScroller({ scrollTo, stop: vi.fn(), start: vi.fn() });

    scrollToHash(clickEvent(), '#golfhelm');

    expect(scrollTo).toHaveBeenCalledWith(target);
    expect(target.scrollIntoView).not.toHaveBeenCalled();
    target.remove();
  });

  it('jumps natively with Reduce Motion on, and where no scroller is mounted', () => {
    const target = document.createElement('section');
    target.id = 'golfhelm';
    target.scrollIntoView = vi.fn();
    document.body.appendChild(target);
    const scrollTo = vi.fn();
    setMarketingScroller({ scrollTo, stop: vi.fn(), start: vi.fn() });
    mockMatchMedia((query) => query === '(prefers-reduced-motion: reduce)');

    scrollToHash(clickEvent(), '#golfhelm');
    expect(scrollTo).not.toHaveBeenCalled();
    expect(target.scrollIntoView).toHaveBeenCalledWith({ behavior: 'auto' });

    setMarketingScroller(undefined);
    mockMatchMedia(() => false);
    scrollToHash(clickEvent(), '#golfhelm');
    expect(target.scrollIntoView).toHaveBeenLastCalledWith({ behavior: 'smooth' });
    target.remove();
  });
});
