import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let native = true;
vi.mock('@/lib/utils/capacitor', () => ({ isNativeApp: () => native }));
let motion: 'full' | 'fade' | 'off' = 'full';
vi.mock('../../lib/reduced-motion', () => ({ chMotionModeNow: () => motion }));

import { keyboardUp, StatusTapToTop, statusTapTarget } from '../status-tap';

/**
 * NA-4 (owner pick, 3 Dec 2026): the app's status-bar tap takes the topmost scroller to its top: an open sheet first,
 * else the top pushed screen that isn't covered; the page itself is the WebView's own. Never on a tracked round or with
 * the keyboard up; smooth with motion on, at once otherwise; nothing on the web.
 */
function scroller(parent: HTMLElement, { top = 0, height = 2000 } = {}): HTMLElement {
  const el = document.createElement('div');
  el.style.overflowY = 'auto';
  Object.defineProperty(el, 'scrollHeight', { value: height, configurable: true });
  Object.defineProperty(el, 'clientHeight', { value: 600, configurable: true });
  el.scrollTop = top;
  el.scrollTo = vi.fn() as typeof el.scrollTo;
  parent.appendChild(el);
  return el;
}
function pushed({ covered = false } = {}): HTMLElement {
  const s = document.createElement('section');
  s.className = 'ch-pscreen';
  if (covered) s.setAttribute('inert', '');
  document.body.appendChild(s);
  return s;
}

beforeEach(() => {
  native = true;
  motion = 'full';
  document.body.innerHTML = '';
  document.body.className = '';
  window.history.replaceState(null, '', '/golf/dashboard/roster/p1');
});
afterEach(() => {
  window.history.replaceState(null, '', '/');
});

describe('statusTapTarget', () => {
  it('the top pushed screen that is not covered: its scrolled list, not the covered one beneath', () => {
    const under = scroller(pushed({ covered: true }), { top: 400 });
    const top = scroller(pushed(), { top: 900 });
    expect(statusTapTarget()).toBe(top);
    expect(statusTapTarget()).not.toBe(under);
  });

  it('an open sheet comes first, over a pushed screen', () => {
    scroller(pushed(), { top: 900 });
    const dialog = document.createElement('dialog');
    dialog.setAttribute('open', '');
    document.body.appendChild(dialog);
    const body = scroller(dialog, { top: 120 });
    expect(statusTapTarget()).toBe(body);
  });

  it('no sheet and no pushed screen: nothing (the WebView scrolls the page itself)', () => {
    expect(statusTapTarget()).toBeNull();
  });

  it('never on a tracked round', () => {
    scroller(pushed(), { top: 900 });
    window.history.replaceState(null, '', '/golf/dashboard/rounds/continue/r1');
    expect(statusTapTarget()).toBeNull();
  });

  it('never with the keyboard up', () => {
    scroller(pushed(), { top: 900 });
    document.body.classList.add('keyboard-open');
    expect(keyboardUp()).toBe(true);
    expect(statusTapTarget()).toBeNull();
    document.body.classList.remove('keyboard-open');
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();
    expect(statusTapTarget()).toBeNull();
  });
});

describe('the statusTap listener', () => {
  it('in the app, a tap scrolls the target smoothly; under Reduce Motion it jumps', () => {
    const list = scroller(pushed(), { top: 900 });
    const view = render(<StatusTapToTop />);
    window.dispatchEvent(new Event('statusTap'));
    expect(list.scrollTo).toHaveBeenLastCalledWith({ top: 0, behavior: 'smooth' });
    motion = 'fade';
    window.dispatchEvent(new Event('statusTap'));
    expect(list.scrollTo).toHaveBeenLastCalledWith({ top: 0, behavior: 'instant' });
    view.unmount();
  });

  it('on the web nothing listens', () => {
    native = false;
    const list = scroller(pushed(), { top: 900 });
    const view = render(<StatusTapToTop />);
    window.dispatchEvent(new Event('statusTap'));
    expect(list.scrollTo).not.toHaveBeenCalled();
    view.unmount();
  });
});
