import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';

/**
 * Swap audit F-30: the loading boundary above the dashboard layout painted Fairway's shell and dashboard skeleton on
 * every cold entry. Clubhouse is the only coach and player UI (Fairway retired, 2026-11-14), so it always draws
 * Clubhouse's frame, and it reads nothing from the request to do so.
 */
vi.mock('server-only', () => ({}));
const reads = vi.hoisted(() => ({ session: 0 }));
vi.mock('@/lib/auth/session', () => ({
  getGolfSessionProfile: async () => {
    reads.session += 1;
    return null;
  },
}));
vi.mock('../lib/fonts', () => ({ clubhouseFontVariables: '' }));

import GolfLoading from '@/app/golf/loading';
import { SPLASH_HIDE_SCRIPT } from '../shell/SplashHide';

describe('/golf loading boundary', () => {
  it('draws the Clubhouse frame, and only it', () => {
    const { container } = render(<GolfLoading />);
    expect(container.querySelector('[data-ui="clubhouse"]')).not.toBeNull();
    expect(container.querySelector('.ch-topbar')).not.toBeNull();
    expect(container.querySelector('[data-loading-frame="neutral"]')).toBeNull();
    expect(container.querySelector('.fairway-ds')).toBeNull();
    expect(reads.session).toBe(0);
  });

  it('marks itself for the front door’s boot script, which hides it on a hard load of the sign in', () => {
    const { container } = render(<GolfLoading />);
    expect(container.querySelector('[data-ch-boot-skeleton]')).not.toBeNull();
  });

  // WebKit holds a new page off screen until it is visually non-empty: over 200 characters in a loaded font, or over
  // 32 by 32 pixels of image, canvas or fixed-size SVG. The skeleton is coloured boxes, so on an iPhone it never showed.
  it('on an iPhone the skeleton paints as it arrives: after it, a canvas WebKit counts as content, drawn at no size', () => {
    const { container } = render(<GolfLoading />);
    const boot = container.querySelector('[data-ch-boot-skeleton]')!;
    const cue = boot.querySelector('canvas[data-ch-boot-paint]') as HTMLCanvasElement | null;
    expect(cue).not.toBeNull();
    // WebKit counts a canvas by its own size, not the size CSS draws it at: 300 by 150 when it gives none.
    const own = (attr: 'width' | 'height', fallback: number) => Number(cue!.getAttribute(attr) ?? fallback);
    expect(own('width', 300) * own('height', 150)).toBeGreaterThan(32 * 32);
    // Nothing on screen, nothing to lay out around, nothing for a screen reader.
    expect(cue!.style.position).toBe('fixed');
    expect(cue!.style.width).toBe('0px');
    expect(cue!.style.height).toBe('0px');
    expect(cue!.getAttribute('aria-hidden')).toBe('true');
    // After the whole skeleton, so the first frame WebKit paints already has all of it.
    const skeleton = boot.querySelector('[data-ui="clubhouse"]')!;
    expect(skeleton.compareDocumentPosition(cue!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('brings the app’s launch splash down once the skeleton is on screen, not when the whole page is in', () => {
    const { container } = render(<GolfLoading />);
    const boot = container.querySelector('[data-ch-boot-skeleton]')!;
    const hide = Array.from(boot.querySelectorAll('script')).find((s) => s.innerHTML === SPLASH_HIDE_SCRIPT);
    expect(hide).toBeDefined();
    // It runs as the parser reaches it: after the paint cue, so its two frames are frames with the skeleton on them.
    const cue = boot.querySelector('canvas[data-ch-boot-paint]')!;
    expect(cue.compareDocumentPosition(hide!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
