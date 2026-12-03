import { act, cleanup, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import postcss from 'postcss';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PRESS_SCROLL_QUIET_MS, PRESS_SCROLLING_ATTR, PRESS_TOUCH_DELAY_MS, useChPress } from '../press';

/**
 * B5 / F2 (motion audit 2026-12-03): a finger's press lights in the first frame, by CSS `:active` under a coarse pointer,
 * at 0 ms, and a scroll stands it down (the root's `data-ch-scrolling`). The JS scale keeps its 50 ms guard.
 */

const sheet = readFileSync(join(process.cwd(), 'src/clubhouse/styles/controls.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

function coarseActiveRules() {
  const rules: postcss.Rule[] = [];
  postcss.parse(sheet).walkAtRules('media', (at) => {
    if (!/pointer:\s*coarse/.test(at.params)) return;
    at.walkRules((r) => {
      if (/:active/.test(r.selector)) rules.push(r);
    });
  });
  return rules;
}

describe('the zero-delay press wash (CSS)', () => {
  it('rows, segments, pills and every key light on :active at 0 ms under a coarse pointer', () => {
    const rules = coarseActiveRules();
    const sel = rules.map((r) => r.selector).join(' ');
    for (const s of ['.ch-seg__b', '.ch-menu__item', '.ch-group__row', '.ch-lgr__row', '.ch-pill', '.ch-setm-row', '.ch-rsm-row', '.ch-btn__layer']) expect(sel).toContain(s);
    for (const r of rules) {
      const decls = Object.fromEntries(r.nodes.filter((n): n is postcss.Declaration => n.type === 'decl').map((d) => [d.prop, d.value]));
      expect(decls['transition-duration']).toBe('0s');
      // Opacity on the key's layer, or the row's wash colour: never a shadow or a filter.
      expect(Object.keys(decls).sort()).toEqual(expect.arrayContaining(['transition-duration']));
      expect(Object.keys(decls).some((p) => /shadow|filter/.test(p))).toBe(false);
    }
  });

  it('every coarse :active rule stands down while something scrolls', () => {
    for (const r of coarseActiveRules()) for (const s of r.selectors) expect(s.startsWith(`:root:not([${PRESS_SCROLLING_ATTR}])`)).toBe(true);
  });

  it('only a control lights, never a plain row wrapping one (:active holds on every ancestor)', () => {
    const rows = coarseActiveRules().find((r) => r.selector.includes('.ch-group__row'))!;
    expect(rows.selector).toMatch(/:is\(a, button, \[role='button'\]/);
  });
});

function Harness() {
  useChPress(true);
  return (
    <div data-ui="clubhouse">
      <button type="button" className="ch-seg__b">
        Week
      </button>
    </div>
  );
}

function pointer(type: string, pointerType: 'touch' | 'mouse', { x = 0, y = 0 } = {}) {
  const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 });
  Object.defineProperties(e, { pointerId: { value: 1 }, pointerType: { value: pointerType }, isPrimary: { value: true } });
  return e;
}

const animate = vi.fn((..._args: unknown[]) => ({ cancel: vi.fn() }) as unknown as Animation);
const original = Element.prototype.animate;
const root = () => document.documentElement;

describe('the scroll stand-down (lib/press.ts)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    animate.mockClear();
    Element.prototype.animate = animate as unknown as typeof Element.prototype.animate;
    render(<Harness />);
  });
  afterEach(() => {
    cleanup();
    Element.prototype.animate = original;
    vi.useRealTimers();
  });

  it('a scroll marks the root, and the mark clears once it has been quiet', () => {
    expect(root().hasAttribute(PRESS_SCROLLING_ATTR)).toBe(false);
    act(() => void document.dispatchEvent(new Event('scroll')));
    expect(root().hasAttribute(PRESS_SCROLLING_ATTR)).toBe(true);
    act(() => vi.advanceTimersByTime(PRESS_SCROLL_QUIET_MS - 1));
    expect(root().hasAttribute(PRESS_SCROLLING_ATTR)).toBe(true);
    act(() => void document.dispatchEvent(new Event('scroll')));
    act(() => vi.advanceTimersByTime(PRESS_SCROLL_QUIET_MS - 1));
    expect(root().hasAttribute(PRESS_SCROLLING_ATTR)).toBe(true);
    act(() => vi.advanceTimersByTime(1));
    expect(root().hasAttribute(PRESS_SCROLLING_ATTR)).toBe(false);
  });

  it('a finger moving past the slop marks the root too', () => {
    const seg = screen.getByText('Week');
    act(() => void seg.dispatchEvent(pointer('pointerdown', 'touch')));
    act(() => void seg.dispatchEvent(pointer('pointermove', 'touch', { y: 14 })));
    expect(root().hasAttribute(PRESS_SCROLLING_ATTR)).toBe(true);
  });

  it("a finger's press mark goes on at once: no wash fades in from the resting colour", () => {
    const seg = screen.getByText('Week');
    act(() => void seg.dispatchEvent(pointer('pointerdown', 'touch')));
    act(() => vi.advanceTimersByTime(PRESS_TOUCH_DELAY_MS));
    expect(seg.hasAttribute('data-ch-pressed')).toBe(true);
    const fadeIns = animate.mock.calls.filter((c) => {
      const frames = c[0] as Array<Record<string, string>>;
      return frames.length === 2 && 'backgroundColor' in frames[0]! && (c[1] as KeyframeAnimationOptions).duration !== 0;
    });
    expect(fadeIns).toHaveLength(0);
  });
});
