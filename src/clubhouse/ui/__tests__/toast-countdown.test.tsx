import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * CB-1 (owner pick B, 3 Dec 2026): a ring around Undo empties as the 10 seconds run, and shows when it is paused. The ring
 * is drawn from the toast's own clock (the one that decides when the held work commits), so it freezes exactly when that
 * clock does (a pointer, focus, a finger, the page hidden), empties what is left over the time the clock then has, and
 * reaches nothing as the toast leaves. Only a toast with an action and a clock has one. Nothing ticks aloud: the ring is
 * hidden from assistive tech, the key stays named "Undo" and the title never changes.
 */

vi.mock('../../lib/haptics', () => ({ haptic: vi.fn() }));
const motion = vi.hoisted(() => ({ reduced: false }));
vi.mock('../../lib/reduced-motion', async (orig) => ({ ...(await orig<object>()), useChReducedMotion: () => motion.reduced }));

import { CH_TOAST_ACTION_MS, PILL_DONE_MS, ToastProvider, chCountdownAt, useToast, type ToastInput } from '../Toast';

let show!: (t: ToastInput) => void;
function Capture() {
  const toast = useToast();
  useEffect(() => {
    show = toast;
  }, [toast]);
  return null;
}

type Run = { keyframes: Keyframe[]; options: KeyframeAnimationOptions; cancel: ReturnType<typeof vi.fn> };
let runs: Run[] = [];
const hide = (state: 'hidden' | 'visible') => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
  act(() => void document.dispatchEvent(new Event('visibilitychange')));
};
const ring = () => document.querySelector<SVGSVGElement>('.ch-toast__ring');
/** How full the ring stands: 1 full, 0 empty (its arc's dash offset on a 100-long path). */
const scale = () => 1 - Number(document.querySelector<SVGCircleElement>('.ch-toast__ring-fg')!.style.strokeDashoffset) / 100;
const off = (full: number) => ({ strokeDashoffset: String(Math.round((1 - full) * 1e4) / 100) });
const lastRun = () => runs[runs.length - 1]!;

beforeEach(() => {
  vi.useFakeTimers();
  motion.reduced = false;
  runs = [];
  // jsdom has no Web Animations: record what the ring asks for.
  (Element.prototype as unknown as { animate: unknown }).animate = function (keyframes: Keyframe[], options: KeyframeAnimationOptions) {
    const run = { keyframes, options, cancel: vi.fn() };
    runs.push(run);
    return run as unknown as Animation;
  };
  render(
    <ToastProvider>
      <Capture />
    </ToastProvider>,
  );
});
afterEach(() => {
  cleanup();
  hide('visible');
  delete (Element.prototype as unknown as { animate?: unknown }).animate;
  vi.useRealTimers();
});

const undo = (over: Partial<ToastInput> = {}) => act(() => show({ title: 'Publishing in 10 seconds', body: '9 players hear when it goes.', action: { label: 'Undo', run: vi.fn() }, holdMs: CH_TOAST_ACTION_MS, ...over }));

describe('which toasts count down', () => {
  it('an Undo key has the ring, hidden from assistive tech and keeping the key’s name; a confirmation and an error Retry have none', () => {
    act(() => show({ title: 'Saved' }));
    expect(ring()).toBeNull();
    act(() => show({ title: 'Couldn’t save', tone: 'error', action: { label: 'Try again', run: vi.fn() } }));
    expect(ring()).toBeNull();
    undo();
    const r = ring()!;
    expect(r).toHaveAttribute('aria-hidden', 'true');
    expect(r.getAttribute('role')).toBeNull();
    expect(r.closest('button')).toBe(screen.getByRole('button', { name: 'Undo' }));
    expect(r.closest('.ch-toast')?.textContent).toContain('Publishing in 10 seconds');
  });
});

describe('the ring is the toast’s own clock', () => {
  it('starts full and empties linearly to nothing over the ten seconds', () => {
    undo();
    expect(scale()).toBe(1);
    expect(ring()).not.toHaveAttribute('data-ch-paused');
    expect(lastRun().options).toMatchObject({ duration: CH_TOAST_ACTION_MS, easing: 'linear', fill: 'forwards' });
    expect(lastRun().keyframes).toEqual([off(1), { strokeDashoffset: '100' }]);
  });

  it('a pointer resting on it freezes the ring where the clock stopped, says it is paused, and empties the rest when it leaves', () => {
    undo();
    const card = ring()!.closest('.ch-toast')!;
    act(() => void vi.advanceTimersByTime(4000));
    fireEvent.pointerOver(card, { pointerType: 'mouse' });
    expect(ring()).toHaveAttribute('data-ch-paused');
    expect(scale()).toBeCloseTo(0.6, 5);
    expect(runs[0]!.cancel).toHaveBeenCalled();
    // Held for a long read: neither the clock nor the ring moves.
    act(() => void vi.advanceTimersByTime(30_000));
    expect(screen.getByText('Publishing in 10 seconds')).toBeTruthy();
    expect(scale()).toBeCloseTo(0.6, 5);
    fireEvent.pointerOut(card, { pointerType: 'mouse' });
    expect(ring()).not.toHaveAttribute('data-ch-paused');
    expect(lastRun().keyframes[0]).toEqual(off(0.6));
    expect(lastRun().options.duration).toBe(6000);
    // The ring's end is the toast's end.
    act(() => void vi.advanceTimersByTime(5999));
    expect(screen.getByText('Publishing in 10 seconds')).toBeTruthy();
    act(() => void vi.advanceTimersByTime(1));
    expect(screen.queryByText('Publishing in 10 seconds')).toBeNull();
  });

  it('focus inside it pauses it too, as the clock does for a keyboard or VoiceOver user', () => {
    undo();
    act(() => void vi.advanceTimersByTime(2500));
    act(() => screen.getByRole('button', { name: 'Undo' }).focus());
    expect(ring()).toHaveAttribute('data-ch-paused');
    expect(scale()).toBeCloseTo(0.75, 5);
  });

  it('the app going to the background pauses it, and it picks up from there when it comes back', () => {
    undo();
    act(() => void vi.advanceTimersByTime(1000));
    hide('hidden');
    expect(ring()).toHaveAttribute('data-ch-paused');
    expect(scale()).toBeCloseTo(0.9, 5);
    act(() => void vi.advanceTimersByTime(60_000));
    hide('visible');
    expect(ring()).not.toHaveAttribute('data-ch-paused');
    expect(lastRun().keyframes[0]).toEqual(off(0.9));
    expect(lastRun().options.duration).toBe(9000);
  });

  it('let go near the end, the clock gets its floor of 1.5 s and the ring empties what it showed over that, never filling back up', () => {
    undo();
    const card = ring()!.closest('.ch-toast')!;
    act(() => void vi.advanceTimersByTime(9500));
    fireEvent.pointerOver(card, { pointerType: 'mouse' });
    expect(scale()).toBeCloseTo(0.05, 5);
    fireEvent.pointerOut(card, { pointerType: 'mouse' });
    expect(lastRun().keyframes[0]).toEqual(off(0.05));
    expect(lastRun().options.duration).toBe(1500);
    act(() => void vi.advanceTimersByTime(1500));
    expect(screen.queryByText('Publishing in 10 seconds')).toBeNull();
  });

  it('raised while the app is in the background, it waits full until it is seen', () => {
    hide('hidden');
    undo();
    expect(ring()).toHaveAttribute('data-ch-paused');
    expect(scale()).toBe(1);
    // Nothing runs on while it waits: whatever started as it mounted was stopped at once.
    expect(runs.every((r) => r.cancel.mock.calls.length > 0)).toBe(true);
    act(() => void vi.advanceTimersByTime(60_000));
    expect(screen.getByText('Publishing in 10 seconds')).toBeTruthy();
    expect(scale()).toBe(1);
  });
});

describe('Reduce Motion', () => {
  it('steps the ring down once a second instead of gliding', () => {
    motion.reduced = true;
    undo();
    expect(lastRun().options.easing).toBe('steps(10, end)');
  });
});

describe('chCountdownAt', () => {
  it.each([
    // from, elapsed ms, over ms, stands at
    [1, 0, 10_000, 1],
    [1, 4000, 10_000, 0.6],
    [0.6, 3000, 6000, 0.3],
    [0.5, 9000, 1000, 0],
    [0.4, -50, 1000, 0.4],
    [0.4, 10, 0, 0],
  ])('from %f, %i ms into %i ms: %f', (from, elapsed, ms, at) => {
    expect(chCountdownAt({ from, at: 1000, ms }, 1000 + elapsed)).toBeCloseTo(at, 5);
  });
});

describe('the Messages pill', () => {
  it('holds a done line at least 5 seconds, long enough to read (it was 1.7 s; TEST-METHOD 2026-12-03 read-time floor)', () => {
    expect(PILL_DONE_MS).toBeGreaterThanOrEqual(5000);
  });
});
