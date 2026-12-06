// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readDynamicTypeReadScale, readDynamicTypeScale, useChDynamicType } from '../lib/dynamic-type';
import { typeScaleValue } from '../lib/type-scale';
import { TYPE_SCALE_BOOT } from '../shell/TypeScaleScript';

/**
 * Phone premium sweep (12 Nov 2026): the server renders Clubhouse at type scale 1, and lib/dynamic-type.ts read the
 * iPhone's Text Size at hydration, so off the default size every word on the page resized in one frame on each cold
 * load. TypeScaleScript stamps the scale before first paint; its maths must be the library's, size for size, and the
 * hook must then change nothing.
 */
const root = document.documentElement;
const stamped = () => root.style.getPropertyValue('--ch-type-scale');
const stampedRead = () => root.style.getPropertyValue('--ch-type-scale-read');
const boot = () => new Function(TYPE_SCALE_BOOT)();

/** A phone whose `-apple-system-body` reads `px` (WebKit's Text Size), or a desk (`coarse: false`). */
function device(px: number, { coarse = true }: { coarse?: boolean } = {}) {
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(pointer: coarse)' ? coarse : false, media: q, addEventListener() {}, removeEventListener() {} }));
  // jsdom has no system fonts: the probe's `font` keeps what it was given, and its computed size is the reading.
  const proto = CSSStyleDeclaration.prototype;
  const had = Object.getOwnPropertyDescriptor(proto, 'font');
  Object.defineProperty(proto, 'font', {
    configurable: true,
    get(this: { __font?: string }) {
      return this.__font ?? '';
    },
    set(this: { __font?: string }, v: string) {
      this.__font = v;
    },
  });
  const real = window.getComputedStyle.bind(window);
  vi.spyOn(window, 'getComputedStyle').mockImplementation((el: Element, pseudo?: string | null) =>
    el instanceof HTMLElement && el.style.font === '-apple-system-body' ? ({ fontSize: `${px}px` } as unknown as CSSStyleDeclaration) : real(el, pseudo),
  );
  return () => {
    if (had) Object.defineProperty(proto, 'font', had);
    else delete (proto as unknown as Record<string, unknown>).font;
  };
}

let restore: (() => void) | null = null;
beforeEach(() => {
  window.history.replaceState(null, '', '/golf/dashboard/stats');
  root.style.removeProperty('--ch-type-scale');
  root.style.removeProperty('--ch-type-scale-read');
});
afterEach(() => {
  cleanup();
  restore?.();
  restore = null;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  root.style.removeProperty('--ch-type-scale');
  root.style.removeProperty('--ch-type-scale-read');
});

function Clubhouse() {
  useChDynamicType();
  return null;
}

describe('TypeScaleScript: the first frame is already at the iPhone’s Text Size', () => {
  it.each([14, 15, 16, 17, 19, 21, 23])('stamps what the library reads at a %ipx body', (px) => {
    restore = device(px);
    boot();
    const want = readDynamicTypeScale(document);
    expect(stamped()).toBe(want == null ? '' : typeScaleValue(want));
  });

  it('caps above XXL as the library does', () => {
    restore = device(26);
    boot();
    expect(stamped()).toBe(typeScaleValue(readDynamicTypeScale(document)!));
    expect(stamped()).toBe(typeScaleValue(23 / 17));
  });

  // NA-9 (owner pick, 3 Dec 2026): reading text keeps growing past XXL, to AX3 (40px), on its own scale; chrome stays capped.
  it.each([19, 23, 28, 33, 40, 47, 53])('stamps the reading scale the library reads at a %ipx body', (px) => {
    restore = device(px);
    boot();
    expect(stampedRead()).toBe(typeScaleValue(readDynamicTypeReadScale(document)!));
    expect(stamped()).toBe(typeScaleValue(readDynamicTypeScale(document)!));
  });

  it('the reading scale passes XXL and stops at AX3; the chrome scale stops at XXL', () => {
    restore = device(33);
    boot();
    expect(stampedRead()).toBe(typeScaleValue(33 / 17));
    expect(stamped()).toBe(typeScaleValue(23 / 17));
    restore();
    restore = device(53);
    boot();
    expect(stampedRead()).toBe(typeScaleValue(40 / 17));
  });

  it('the hook keeps both scales the script stamped, and stamps no reading scale at the default size', () => {
    restore = device(33);
    boot();
    const before = [stamped(), stampedRead()];
    render(<Clubhouse />);
    expect([stamped(), stampedRead()]).toEqual(before);
    cleanup();
    restore();
    root.style.removeProperty('--ch-type-scale');
    root.style.removeProperty('--ch-type-scale-read');
    restore = device(17);
    boot();
    render(<Clubhouse />);
    expect(stampedRead()).toBe('');
  });

  // F-0014 (audit 13 Nov 2026, CR-03): below the default Text Size the scale was clamped to 14/17, so the 12, 13 and 14
  // steps drew at 9.9, 10.7 and 11.5px on every phone page. A Mac's WebKit (13px body) under a touch emulation took the
  // same path. Text Size is followed upward only: phone text never goes under its step.
  it.each([12, 13, 14, 15, 16])('stamps nothing below the default Text Size (%ipx body), so no step draws under its size', (px) => {
    restore = device(px);
    boot();
    expect(stamped()).toBe('');
    expect(readDynamicTypeScale(document)).toBeNull();
  });

  it('hydration changes nothing: the hook writes the value the script stamped', () => {
    restore = device(21);
    boot();
    const before = stamped();
    expect(before).not.toBe('');
    render(<Clubhouse />);
    expect(stamped()).toBe(before);
  });

  it('only on the Clubhouse’s own pages, and only on a touch screen', () => {
    restore = device(21);
    window.history.replaceState(null, '', '/golf/login');
    boot();
    expect(stamped()).toBe('');
    window.history.replaceState(null, '', '/clubhouse-preview/home');
    boot();
    expect(stamped()).not.toBe('');
    root.style.removeProperty('--ch-type-scale');
    restore();
    restore = device(21, { coarse: false });
    window.history.replaceState(null, '', '/golf/dashboard');
    boot();
    expect(stamped()).toBe('');
  });
});
