/**
 * @vitest-environment jsdom
 *
 * CH-1613 under Reduce Motion (motion audit 2026-12-03, P3: `NavPlate` jumped). Nothing travels: the plate is placed on
 * the new row and fades in there over the quick beat, opacity only. With motion on it glides; Animations off places it.
 */
import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const prefs = vi.hoisted(() => ({ showAnimations: true }));
vi.mock('@/hooks/golf/use-appearance-preferences', () => ({ useAppearancePreferences: () => ({ showAnimations: prefs.showAnimations, updatePreferences: vi.fn() }) }));

import { NavPlate } from '../NavPlate';

let reduce = false;
let observer: MutationCallback | null = null;
const calls: Array<{ keyframes: Keyframe[]; options: KeyframeAnimationOptions }> = [];

beforeEach(() => {
  calls.length = 0;
  vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.stubGlobal('cancelAnimationFrame', () => {});
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce') ? reduce : false, addEventListener() {}, removeEventListener() {} }));
  const Real = MutationObserver;
  vi.stubGlobal(
    'MutationObserver',
    class extends Real {
      constructor(cb: MutationCallback) {
        super(cb);
        observer = cb;
      }
    },
  );
  HTMLElement.prototype.animate = function (keyframes: Keyframe[], options: KeyframeAnimationOptions) {
    calls.push({ keyframes, options });
    return { cancel() {} } as unknown as Animation;
  } as HTMLElement['animate'];
});

afterEach(() => {
  vi.unstubAllGlobals();
  reduce = false;
  prefs.showAnimations = true;
  delete (HTMLElement.prototype as Partial<HTMLElement>).animate;
});

function mount() {
  const view = render(
    <nav className="ch-nav">
      <NavPlate />
      <a className="ch-navitem" href="/a" aria-current="page">
        A
      </a>
      <a className="ch-navitem" href="/b">
        B
      </a>
    </nav>,
  );
  const [a, b] = Array.from(view.container.querySelectorAll<HTMLElement>('.ch-navitem'));
  a!.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 40 }) as DOMRect;
  b!.getBoundingClientRect = () => ({ left: 0, top: 48, width: 200, height: 40 }) as DOMRect;
  return {
    move: () =>
      act(() => {
        a!.removeAttribute('aria-current');
        b!.setAttribute('aria-current', 'page');
        observer?.([], {} as MutationObserver);
      }),
  };
}

describe('the nav plate under Reduce Motion', () => {
  it('fades in on the new row over 180 ms, opacity only, and never travels', () => {
    reduce = true;
    mount().move();
    expect(calls).toHaveLength(1);
    expect(calls[0]!.keyframes).toEqual([{ opacity: 0 }, { opacity: 1 }]);
    expect(calls[0]!.options.duration).toBe(180);
    expect(calls[0]!.keyframes.some((k) => 'transform' in k)).toBe(false);
  });

  it('with motion on it glides by transform', () => {
    mount().move();
    expect(calls).toHaveLength(1);
    expect(calls[0]!.keyframes.every((k) => 'transform' in k)).toBe(true);
  });

  it('with Animations off it is placed at once', () => {
    prefs.showAnimations = false;
    mount().move();
    expect(calls).toHaveLength(0);
  });
});
