/**
 * @vitest-environment jsdom
 *
 * A theme swap never starts a view transition while a route transition is in flight (motion audit 2026-12-03, task 9):
 * a second view transition would skip the page's, so mid-push the theme lands at once.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyThemeAnimated, routeTransitionInFlight } from '../theme';

/** The document's view-transition members, loosely, so the test can add and remove them. */
const doc = document as unknown as { startViewTransition?: (cb: () => void) => unknown; activeViewTransition?: unknown; getAnimations?: () => Animation[] };

beforeEach(() => {
  vi.spyOn(window, 'matchMedia').mockImplementation((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList);
  doc.startViewTransition = vi.fn((cb: () => void) => {
    cb();
    return {};
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  delete doc.startViewTransition;
  delete doc.activeViewTransition;
  document.body.innerHTML = '';
  document.documentElement.removeAttribute('data-fw-theme');
});

describe('the theme guard', () => {
  it('cross-fades through a view transition when nothing else is moving', () => {
    expect(routeTransitionInFlight()).toBe(false);
    applyThemeAnimated('dark');
    expect(doc.startViewTransition).toHaveBeenCalledTimes(1);
  });

  it('applies at once while the document has an active view transition', () => {
    doc.activeViewTransition = {};
    applyThemeAnimated('dark');
    expect(doc.startViewTransition).not.toHaveBeenCalled();
    expect(document.documentElement.getAttribute('data-fw-theme')).toBe('dark');
  });

  it('applies at once while Clubhouse draws a push or pop by hand', () => {
    document.body.innerHTML = '<div id="ch-content" data-ch-arriving=""></div>';
    expect(routeTransitionInFlight()).toBe(true);
    applyThemeAnimated('dark');
    expect(doc.startViewTransition).not.toHaveBeenCalled();
  });

  it('sees a running ::view-transition animation where activeViewTransition is missing', () => {
    const d = doc;
    d.getAnimations = () => [{ playState: 'running', effect: { pseudoElement: '::view-transition-old(root)' } } as unknown as Animation];
    try {
      expect(routeTransitionInFlight()).toBe(true);
    } finally {
      delete d.getAnimations;
    }
  });
});
