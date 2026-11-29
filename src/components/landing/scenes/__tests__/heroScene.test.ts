// @vitest-environment jsdom

/**
 * ============================================================================
 * heroScene + thesisScene — the first-paint hand-off
 * ----------------------------------------------------------------------------
 * Regression coverage for the hero and thesis glitches on a cold load of `/`:
 *
 * - The arc drew in full on the first paint and then vanished at hydration
 *   (the server ships it drawn; this scene parks it at zero length). It is now
 *   gated, and released only AFTER it is parked.
 * - The entrance started part-way through, or already finished on a slow
 *   phone, because GSAP's wall clock ran through the hydration commit. It now
 *   waits for a steady ticker frame.
 * - An iPad rotation re-ran the scene through `gsap.matchMedia` and replayed
 *   the whole entrance in front of the reader.
 * - The thesis painted resolved and then snapped into its stacked state where
 *   it reaches into the first screen (iPad portrait, tall desktops).
 *
 * The scenes are plain functions of `SceneContext`, so they are called
 * directly, as in products' dockScene.test.ts.
 * ========================================================================== */

import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { ScrollTrigger, gsap } from '@/lib/motion/gsap/register';
import type { SceneContext } from '@/lib/motion/gsap/useScene';
import { heroScene } from '../heroScene';
import { thesisScene } from '../thesisScene';

const ARC_LENGTH = 400;

function buildHero(): { root: HTMLElement; arc: SVGPathElement; hiddenArc: SVGPathElement } {
  const root = document.createElement('section');
  root.innerHTML = `
    <h1 data-hero="headline">The operating system for college golf</h1>
    <p data-hero="sub">Coaching, performance and program in one place.</p>
    <div data-hero="actions"><a href="/login">Log in</a></div>
    <div data-hero="plate"></div>
    <svg><path data-hero="arc" data-frame="portrait" d="M0 0 L10 10"></path></svg>
    <svg><path data-hero="arc" data-frame="landscape" d="M0 0 L10 10"></path></svg>
  `;
  document.body.appendChild(root);
  const hiddenArc = root.querySelector<SVGPathElement>('[data-frame="portrait"]')!;
  const arc = root.querySelector<SVGPathElement>('[data-frame="landscape"]')!;
  // jsdom has no layout: only the frame the current aspect ratio shows has a
  // box, and jsdom implements no SVG geometry at all.
  arc.getClientRects = () => ({ length: 1 }) as DOMRectList;
  (arc as unknown as { getTotalLength: () => number }).getTotalLength = () => ARC_LENGTH;
  return { root, arc, hiddenArc };
}

function makeContext(root: HTMLElement, overrides: Partial<SceneContext> = {}): SceneContext {
  return { root, breakpoint: 'mobile', reduced: false, compact: true, mm: {} as gsap.Context, ...overrides };
}

const ready = (el: Element | null) => el?.hasAttribute('data-anim-ready') ?? false;

/** The paused arrival timeline the scene builds, and the ticker listener that starts it. */
function runHero(root: HTMLElement) {
  const timeline = vi.spyOn(gsap, 'timeline');
  const tickerAdd = vi.spyOn(gsap.ticker, 'add');
  const cleanup = heroScene(makeContext(root));
  const enter = timeline.mock.results
    .map((r) => r.value as gsap.core.Timeline)
    .find((tl) => tl.vars.paused === true && !tl.scrollTrigger);
  const start = tickerAdd.mock.calls[0]?.[0] as ((time: number, deltaTime: number, frame: number) => void) | undefined;
  timeline.mockRestore();
  tickerAdd.mockRestore();
  return { cleanup: cleanup as () => void, enter: enter!, start };
}

afterEach(() => {
  ScrollTrigger.getAll().forEach((st) => st.kill());
  gsap.globalTimeline.clear();
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

// ScrollTrigger's sync interval and rAF loop outlive the file otherwise (see
// dockScene.test.ts).
afterAll(() => ScrollTrigger.disable());

describe('heroScene — the arc gate', () => {
  it('releases the arc only once it is parked at zero length, never while still drawn', () => {
    const { root, arc, hiddenArc } = buildHero();
    let offsetWhenReleased: string | undefined;
    const setAttribute = arc.setAttribute.bind(arc);
    arc.setAttribute = (name: string, value: string) => {
      if (name === 'data-anim-ready') offsetWhenReleased = arc.style.strokeDashoffset;
      setAttribute(name, value);
    };

    const { cleanup } = runHero(root);

    expect(ready(arc)).toBe(true);
    expect(ready(hiddenArc)).toBe(true);
    expect(parseFloat(offsetWhenReleased ?? 'NaN')).toBe(ARC_LENGTH);

    cleanup();
    expect(ready(arc)).toBe(false);
    expect(ready(hiddenArc)).toBe(false);
  });

  it('reduced motion: every arrival target and the arc are released, the arc fully drawn', () => {
    const { root, arc, hiddenArc } = buildHero();
    const cleanup = heroScene(makeContext(root, { reduced: true })) as () => void;

    for (const sel of ['headline', 'sub', 'actions', 'plate']) {
      expect(ready(root.querySelector(`[data-hero="${sel}"]`)), sel).toBe(true);
    }
    expect(ready(arc)).toBe(true);
    expect(ready(hiddenArc)).toBe(true);
    expect(parseFloat(arc.style.strokeDashoffset)).toBe(0);

    cleanup();
    expect(ready(root.querySelector('[data-hero="headline"]'))).toBe(false);
    expect(ready(arc)).toBe(false);
  });
});

describe('heroScene — the entrance starts on the first steady frame', () => {
  it('does not start during a long hydration frame, then starts from zero', () => {
    const { root } = buildHero();
    const { enter, start, cleanup } = runHero(root);

    expect(start).toBeDefined();
    expect(enter.paused()).toBe(true);

    // The hydration commit and first paint: one long gap on GSAP's wall clock.
    start!(0, 240, 1);
    expect(enter.paused()).toBe(true);
    expect(enter.time()).toBe(0);

    // An ordinary frame: the entrance starts here, at its very first frame.
    start!(0.25, 16, 2);
    expect(enter.paused()).toBe(false);
    expect(enter.time()).toBe(0);

    cleanup();
  });

  it('a 30fps frame (Low Power Mode) counts as steady', () => {
    const { root } = buildHero();
    const { enter, start, cleanup } = runHero(root);
    start!(0, 34, 1);
    expect(enter.paused()).toBe(false);
    cleanup();
  });

  it('a device that never settles still gets its entrance', () => {
    const { root } = buildHero();
    const { enter, start, cleanup } = runHero(root);
    for (let frame = 1; frame < 8; frame += 1) start!(frame, 200, frame);
    expect(enter.paused()).toBe(true);
    start!(8, 200, 8);
    expect(enter.paused()).toBe(false);
    cleanup();
  });

  it('a teardown before the steady frame drops the pending start', () => {
    const { root } = buildHero();
    const remove = vi.spyOn(gsap.ticker, 'remove');
    const { start, cleanup } = runHero(root);
    cleanup();
    expect(remove).toHaveBeenCalledWith(start);
  });
});

describe('heroScene — a breakpoint re-run does not replay the entrance', () => {
  it('renders the arrived hero at once after an iPad rotation', () => {
    const { root } = buildHero();
    const first = runHero(root);
    first.start!(0, 16, 1);
    first.enter.progress(1);
    first.cleanup();

    // gsap.matchMedia re-runs the scene on the same element.
    const second = runHero(root);
    expect(second.start).toBeUndefined();
    const lines = [...root.querySelectorAll('[data-hero="headline"] .fw-line')];
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) expect(gsap.getProperty(line, 'yPercent')).toBe(0);
    expect(gsap.getProperty(root.querySelector('[data-hero="sub"]'), 'opacity')).toBe(1);
    second.cleanup();
  });

  it('a fresh mount (a new element) still gets its entrance', () => {
    const first = buildHero();
    const a = runHero(first.root);
    a.start!(0, 16, 1);
    a.enter.progress(1);
    a.cleanup();

    const { root } = buildHero();
    const b = runHero(root);
    expect(b.start).toBeDefined();
    expect(b.enter.paused()).toBe(true);
    b.cleanup();
  });
});

describe('thesisScene — the first-paint gate', () => {
  function buildThesis(): HTMLElement {
    const root = document.createElement('section');
    root.innerHTML = `
      <p data-thesis="pillars">
        <span data-thesis="pillar">Coaching</span>
        <span data-thesis="sep">/</span>
        <span data-thesis="pillar">Performance</span>
        <span data-thesis="sep">/</span>
        <span data-thesis="pillar">Program</span>
      </p>
      <h2 data-thesis="statement">One system for the whole program.</h2>
      <p data-thesis="body">Everything a coach needs, in one place.</p>
    `;
    document.body.appendChild(root);
    return root;
  }
  const gated = (root: HTMLElement) =>
    (['pillars', 'statement', 'body'] as const).map((k) => root.querySelector(`[data-thesis="${k}"]`)!);

  it('releases pillars, statement and body only once the sentences are behind their masks', () => {
    const root = buildThesis();
    const statement = root.querySelector('[data-thesis="statement"]')!;
    let maskedWhenReleased = false;
    const setAttribute = statement.setAttribute.bind(statement);
    statement.setAttribute = (name: string, value: string) => {
      if (name === 'data-anim-ready') maskedWhenReleased = statement.querySelector('.fw-line') !== null;
      setAttribute(name, value);
    };

    const cleanup = thesisScene(makeContext(root)) as () => void;
    for (const el of gated(root)) expect(ready(el)).toBe(true);
    expect(maskedWhenReleased).toBe(true);

    cleanup();
    for (const el of gated(root)) expect(ready(el)).toBe(false);
  });

  it('reduced motion: released and settled, handed back on teardown', () => {
    const root = buildThesis();
    const cleanup = thesisScene(makeContext(root, { reduced: true })) as () => void;
    for (const el of gated(root)) expect(ready(el)).toBe(true);
    expect(gsap.getProperty(root.querySelector('[data-thesis="statement"]'), 'opacity')).toBe(1);
    cleanup();
    for (const el of gated(root)) expect(ready(el)).toBe(false);
  });
});
