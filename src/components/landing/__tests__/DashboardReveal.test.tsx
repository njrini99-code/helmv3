// =============================================================================
// DashboardReveal — where `#golfhelm` lands, it lands on the dashboard.
//
// Every way in (the hero's "Explore GolfHelm", the footer's GolfHelm link, a
// shared /#golfhelm) stops at the section's scroll margin. At 90px that was
// progress 0 of the desktop settle, and progress 0 is opacity 0: desktop and
// iPad landed on an empty band, and a cold /#golfhelm load blanked the
// dashboard at hydration. From `md` the margin is -30vh, which is progress 0.6
// of the 150vh section, past the 0.5 where the settle completes.
//
// jsdom has no layout, so the section's rect is supplied for the landing spot
// and the first frame pass (run inside mount) is read off the frame.
// =============================================================================

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { DashboardReveal } from '../DashboardReveal';

const VH = 800;
let sectionTop = 0;

beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', vi.fn(() => 1));
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  Object.defineProperty(window, 'innerWidth', { value: 1280, configurable: true });
  Object.defineProperty(window, 'innerHeight', { value: VH, configurable: true });
  vi.mocked(window.matchMedia).mockImplementation(
    (query: string) =>
      ({
        matches: query === '(min-width: 768px)',
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }) as unknown as MediaQueryList,
  );
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const section = this.id === 'golfhelm';
    const top = section ? sectionTop : 0;
    const height = section ? 1.5 * VH : 0;
    return { top, bottom: top + height, height, left: 0, right: 1280, width: 1280, x: 0, y: top, toJSON: () => ({}) } as DOMRect;
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function frame(container: HTMLElement): HTMLElement {
  return container.querySelector('[role="img"]') as HTMLElement;
}

describe('DashboardReveal — the #golfhelm landing spot', () => {
  it('declares the -30vh margin from md, and keeps 90px on the phone', () => {
    const { container } = render(<DashboardReveal />);
    const section = container.querySelector('#golfhelm')!;
    expect(section.className).toContain('scroll-mt-[90px]');
    expect(section.className).toContain('md:scroll-mt-[-30vh]');
    expect(section.className).toContain('md:h-[150vh]');
  });

  it('at that margin the dashboard is fully settled and fully opaque', () => {
    // Landed: the section's top is 30vh above the viewport's.
    sectionTop = -0.3 * VH;
    const { container } = render(<DashboardReveal />);
    const f = frame(container);
    expect(f.style.opacity).toBe('1');
    expect(f.style.transform).toContain('rotateX(0deg)');
    expect(f.style.transform).toContain('scale(1)');
  });

  it('the old 90px landing spot was an empty band (why the margin moved)', () => {
    sectionTop = 90;
    const { container } = render(<DashboardReveal />);
    expect(frame(container).style.opacity).toBe('0');
  });
});
