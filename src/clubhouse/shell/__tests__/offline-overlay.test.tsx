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
import { PhoneChromeProvider } from '../phone-chrome';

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
