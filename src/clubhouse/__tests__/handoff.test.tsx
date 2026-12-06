import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dropHandoffCurtain, liftHandoffCurtain } from '../lib/handoff';

/** The hand-off curtain: the fold's last frame, held over the route change until the dashboard's frame mounts. */

const media = (phone: boolean, reduced: boolean) =>
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce') ? reduced : q.includes('max-width') ? phone : false, media: q, addEventListener() {}, removeEventListener() {} }));

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => setTimeout(() => cb(0), 0));
  document.body.innerHTML = '';
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const curtain = () => document.getElementById('ch-handoff-curtain');

describe('the hand-off curtain', () => {
  it('draws the dashboard’s frame: the sidebar’s green and an ivory canvas at the sidebar’s edge', () => {
    media(false, false);
    dropHandoffCurtain();
    const c = curtain()!;
    expect(c.getAttribute('aria-hidden')).toBe('true');
    expect(c.style.pointerEvents).toBe('none');
    const canvas = c.firstElementChild as HTMLElement;
    expect(canvas.style.left).toContain('232px');
    expect(canvas.style.left).toContain('safe-area-inset-left');
    expect(canvas.style.top).toBe('8px');
    expect(canvas.style.borderRadius).toBe('16px');
  });

  it('is one curtain, however often it is dropped', () => {
    media(false, false);
    dropHandoffCurtain();
    dropHandoffCurtain();
    expect(document.querySelectorAll('#ch-handoff-curtain')).toHaveLength(1);
  });

  it("on the phone it is the dashboard's frame: the green bar, then the parchment sheet with the bar's 20px lip for its top corners", () => {
    media(true, false);
    dropHandoffCurtain();
    const c = curtain()!;
    expect(c.children).toHaveLength(1);
    const sheet = c.firstElementChild as HTMLElement;
    // shell.css .ch-topbar::after draws the lip on --ch-radius-xl (20px); the sheet was 16px, so its corners stepped as it lifted.
    expect(sheet.style.borderRadius).toMatch(/^20px 20px 0(px)? 0(px)?$/);
    expect(sheet.style.top).toContain('safe-area-inset-top');
  });

  it('lifts when the dashboard says it is there (reduced motion: at once)', async () => {
    media(false, true);
    dropHandoffCurtain();
    liftHandoffCurtain();
    await vi.advanceTimersByTimeAsync(700);
    expect(curtain()).toBeNull();
  });

  it('lifts at once under Settings › Animations off, with the OS setting on full motion', async () => {
    media(false, false);
    const animate = vi.fn();
    Object.defineProperty(HTMLElement.prototype, 'animate', { value: animate, configurable: true });
    document.documentElement.setAttribute('data-motion', 'off');
    try {
      dropHandoffCurtain();
      liftHandoffCurtain();
      await vi.advanceTimersByTimeAsync(50);
      expect(curtain()).toBeNull();
      expect(animate).not.toHaveBeenCalled();
    } finally {
      document.documentElement.removeAttribute('data-motion');
      delete (HTMLElement.prototype as { animate?: unknown }).animate;
    }
  });

  it('holds what waits for the dashboard to be seen while it is up, and lets it go when it lifts', async () => {
    media(false, true);
    dropHandoffCurtain();
    // The sidebar brand's entrance holds on this (shell.css), so it plays after the dashboard is visible.
    expect(document.documentElement.hasAttribute('data-ch-handoff')).toBe(true);
    liftHandoffCurtain();
    await vi.advanceTimersByTimeAsync(700);
    expect(document.documentElement.hasAttribute('data-ch-handoff')).toBe(false);
  });

  it('lifts on its own if the dashboard never mounts, so a wrong destination is never covered', async () => {
    media(false, true);
    dropHandoffCurtain();
    await vi.advanceTimersByTimeAsync(4800);
    expect(curtain()).toBeNull();
  });

  it("waits for the dashboard's page to replace Home's loading skeleton before it lifts", async () => {
    media(false, true);
    document.body.innerHTML = '<div data-ui="clubhouse"><main aria-busy="true" aria-label="Loading Home"></main></div>';
    dropHandoffCurtain();
    liftHandoffCurtain();
    await vi.advanceTimersByTimeAsync(700);
    expect(curtain()).not.toBeNull();
    document.querySelector('main')!.replaceWith(Object.assign(document.createElement('main'), { className: 'ch-h-main' }));
    await vi.advanceTimersByTimeAsync(50);
    expect(curtain()).toBeNull();
  });

  it('never waits on the page for more than a moment', async () => {
    media(false, true);
    document.body.innerHTML = '<div data-ui="clubhouse"><main aria-busy="true" aria-label="Loading Home"></main></div>';
    dropHandoffCurtain();
    liftHandoffCurtain();
    await vi.advanceTimersByTimeAsync(1400);
    expect(curtain()).not.toBeNull();
    await vi.advanceTimersByTimeAsync(200);
    expect(curtain()).toBeNull();
  });

  it('starts the canvas where the rail ends when this browser folded the sidebar', () => {
    media(false, false);
    document.cookie = 'ch_rail=1; path=/';
    try {
      dropHandoffCurtain();
      expect((curtain()!.firstElementChild as HTMLElement).style.left).toContain('56px');
    } finally {
      document.cookie = 'ch_rail=; path=/; max-age=0';
    }
  });

  it('does nothing on an ordinary page load, with no curtain', () => {
    media(false, false);
    expect(() => liftHandoffCurtain()).not.toThrow();
    expect(curtain()).toBeNull();
  });
});
