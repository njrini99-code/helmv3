/**
 * @vitest-environment jsdom
 *
 * MO-11 and MO-13 (owner picks, 2026-12-03) widen the shared figure (E-6). A control that holds no figure takes its
 * card's (Home's "Open recap" under its round's score), passing over a leaving copy's; and a pushed screen flies one
 * over the live page beneath it, standing the ghost over the screen and hiding the live row's figure until it lands.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { captureShare, CH_SHARING, endShare, flyShare, forgetShare, shareFlying, shareHeld } from '../share-morph';

const rect = (left: number, top: number, width: number, height: number) => () => ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) }) as DOMRect;
let anims: Array<{ keyframes: Keyframe[]; options: KeyframeAnimationOptions; cancel: ReturnType<typeof vi.fn> }> = [];
const timing = { duration: 520, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' };

beforeEach(() => {
  anims = [];
  HTMLElement.prototype.animate = vi.fn(function (this: HTMLElement, keyframes: Keyframe[], options: KeyframeAnimationOptions) {
    const a = { keyframes, options, cancel: vi.fn(), finished: new Promise<void>(() => {}) };
    anims.push(a);
    return a as unknown as Animation;
  }) as unknown as HTMLElement['animate'];
});
afterEach(() => {
  endShare();
  forgetShare();
  document.body.innerHTML = '';
});

describe('a card’s figure, taken by a control beside it (MO-13)', () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <div id="ch-content" class="ch-frame-route">
        <div class="ch-ph-card" data-ch-share-scope="">
          <div class="ch-swap">
            <div inert=""><b id="leaving" data-ch-share="round-score">72</b></div>
            <div><b id="shown" data-ch-share="round-score">70</b><a id="recap" href="/golf/dashboard/rounds/r1?from=home">Open recap</a></div>
          </div>
        </div>
        <a id="lone" href="/golf/dashboard/rounds/r2">Elsewhere</a>
      </div>`;
    document.getElementById('leaving')!.getBoundingClientRect = rect(300, 400, 30, 22);
    document.getElementById('shown')!.getBoundingClientRect = rect(320, 420, 30, 22);
  });

  it('takes the first figure in the nearest scope that is on show, not a leaving copy’s', () => {
    captureShare(document.getElementById('recap')!);
    expect(shareHeld()).toBe(true);
    expect(document.getElementById('shown')!.hasAttribute('data-ch-share-from')).toBe(true);
    expect(document.getElementById('leaving')!.hasAttribute('data-ch-share-from')).toBe(false);
  });

  it('takes nothing for a link outside any scope', () => {
    captureShare(document.getElementById('lone')!);
    expect(shareHeld()).toBe(false);
  });
});

describe('a pushed screen’s flight over the live page (MO-11)', () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <div id="ch-content" class="ch-frame-route">
        <button id="row"><b id="fig" data-ch-share="roster-avg">71.6</b></button>
        <section id="screen" class="ch-pscreen"><dl><dd id="target" data-ch-share="roster-avg">71.6</dd></dl></section>
      </div>`;
    document.getElementById('fig')!.getBoundingClientRect = rect(320, 500, 40, 22);
    document.getElementById('target')!.getBoundingClientRect = rect(390 + 16, 300, 110, 34);
  });

  it('flies over the screen (z), hides the live row figure and the target, and lands where the target rests', () => {
    captureShare(document.getElementById('row')!);
    const screen = document.getElementById('screen')!;
    flyShare(screen, document.getElementById('ch-content'), timing, 390, { z: 51 });
    const host = document.querySelector<HTMLElement>('.ch-share-host')!;
    expect(host.style.zIndex).toBe('51');
    expect(screen.hasAttribute(CH_SHARING)).toBe(true);
    expect(shareFlying(screen)).toBe(true);
    expect(document.getElementById('fig')!.style.visibility).toBe('hidden');
    expect(anims).toHaveLength(2);
    for (const a of anims) expect(a.options).toMatchObject(timing);
    // To the target's resting place: this frame's left (406) less the screen's 390, from the row's 320, 500.
    expect(anims[0]!.keyframes.at(-1)!.transform).toBe(`translate(-304px, -200px) scale(${Math.round((34 / 22) * 10000) / 10000})`);
    const props = new Set(anims.flatMap((a) => a.keyframes.flatMap((k) => Object.keys(k))));
    expect(props).toEqual(new Set(['transform', 'opacity']));
  });

  it('ends at once on an interruption: the ghost goes and the live row figure shows again', () => {
    captureShare(document.getElementById('row')!);
    const screen = document.getElementById('screen')!;
    flyShare(screen, document.getElementById('ch-content'), timing, 390, { z: 51 });
    endShare();
    expect(document.querySelector('.ch-share-host')).toBeNull();
    expect(screen.hasAttribute(CH_SHARING)).toBe(false);
    expect(shareFlying(screen)).toBe(false);
    const fig = document.getElementById('fig')!;
    expect(fig.style.visibility).toBe('');
    expect(fig.hasAttribute('data-ch-share-from')).toBe(false);
  });

  it('a route push keeps its own layer under the bars (no z given)', () => {
    captureShare(document.getElementById('row')!);
    const screen = document.getElementById('screen')!;
    screen.style.setProperty('--ch-z-sticky', '40');
    flyShare(screen, null, timing, 390);
    expect(document.querySelector<HTMLElement>('.ch-share-host')!.style.zIndex).toBe('39');
  });
});
