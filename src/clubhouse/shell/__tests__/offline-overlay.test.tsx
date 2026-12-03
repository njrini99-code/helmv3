/**
 * The offline banner lies over the page (motion audit 2026-12-03, L7 and F8): it never enters the page's flow, so the
 * page does not jump as the connection drops or returns. It slides from under the bar on transform alone and carries
 * no haptic.
 */
import { LazyMotion, domAnimation } from 'motion/react';
import { act, render } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import postcss from 'postcss';
import { afterEach, describe, expect, it, vi } from 'vitest';

const hapticSpy = vi.hoisted(() => vi.fn());
vi.mock('../../lib/haptics', () => ({ haptic: hapticSpy }));
vi.mock('../../lib/track', () => ({ chReport: vi.fn(), chTrail: vi.fn(), chTagSession: vi.fn() }));

import { OfflineBanner } from '../OfflineBanner';
import { PhoneChromeProvider, underlayParts } from '../phone-chrome';

const setOnline = (v: boolean) => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => v });

afterEach(() => {
  setOnline(true);
  hapticSpy.mockClear();
});

describe('the offline banner', () => {
  it('hangs from a zero-height anchor that is always there, so going offline adds nothing to the flow; no haptic', async () => {
    const { container } = render(
      <LazyMotion features={domAnimation}>
        <PhoneChromeProvider>
          <OfflineBanner />
        </PhoneChromeProvider>
      </LazyMotion>,
    );
    const anchor = container.querySelector('.ch-offline-anchor');
    expect(anchor).not.toBeNull();
    expect(anchor!.children.length).toBe(0);
    setOnline(false);
    await act(async () => void window.dispatchEvent(new Event('offline')));
    const banner = anchor!.querySelector<HTMLElement>('.ch-offline');
    expect(banner).not.toBeNull();
    // It starts under the bar and moves by transform only.
    expect(banner!.style.transform).toMatch(/translateY\(-100%\)|translateY\(0%\)|none/);
    expect(hapticSpy).not.toHaveBeenCalled();
  });

  it('a page that opens offline shows the banner in place, with no slide (first paint)', async () => {
    setOnline(false);
    const { container } = render(
      <LazyMotion features={domAnimation}>
        <PhoneChromeProvider>
          <OfflineBanner />
        </PhoneChromeProvider>
      </LazyMotion>,
    );
    await act(async () => {});
    const banner = container.querySelector<HTMLElement>('.ch-offline');
    expect(banner).not.toBeNull();
    expect(banner!.style.transform).not.toMatch(/-100%/);
  });

  it('the empty anchor is not part of the page a pushed screen draws back; with a banner in it, it is', () => {
    document.body.innerHTML = '<div id="ch-canvas"><header class="ch-topbar"></header><div class="ch-offline-anchor"></div><div id="ch-content"></div></div>';
    expect(underlayParts().map((p) => p.className || p.id)).toEqual(['ch-topbar', 'ch-content']);
    document.querySelector('.ch-offline-anchor')!.innerHTML = '<div class="ch-offline"></div>';
    expect(underlayParts().map((p) => p.className || p.id)).toEqual(['ch-topbar', 'ch-offline-anchor', 'ch-content']);
    document.body.innerHTML = '';
  });

  it('is laid over the page in CSS: the anchor is sticky at zero height, the banner absolute inside it', () => {
    const css = postcss.parse(readFileSync(join(process.cwd(), 'src/clubhouse/styles/shell.css'), 'utf8'));
    const decl = (selector: string, prop: string) => {
      let v: string | undefined;
      css.walkRules((rule) => {
        if (rule.parent?.type === 'root' && rule.selector === selector) rule.walkDecls(prop, (d) => void (v = d.value));
      });
      return v;
    };
    expect(decl('.ch-offline-anchor', 'position')).toBe('sticky');
    expect(decl('.ch-offline-anchor', 'height')).toBe('0');
    expect(decl('.ch-offline', 'position')).toBe('absolute');
    // Under the bar's layer, so it slides out from beneath it.
    expect(decl('.ch-offline-anchor', 'z-index')).toBe('calc(var(--ch-z-sticky) - 1)');
  });
});
