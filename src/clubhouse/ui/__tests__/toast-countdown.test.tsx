import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CH_TOAST_ACTION_MS, PILL_DONE_MS, ToastProvider, useToast, type ToastInput } from '../Toast';

const prefs = vi.hoisted(() => ({ showAnimations: true }));
vi.mock('@/hooks/golf/use-appearance-preferences', () => ({ useAppearancePreferences: () => prefs }));

function Raise({ input }: { input: ToastInput }) {
  const show = useToast();
  return (
    <button type="button" onClick={() => show(input)}>
      Raise
    </button>
  );
}

type Call = [Keyframe[], KeyframeAnimationOptions];
const anims: Array<{ pause: ReturnType<typeof vi.fn>; cancel: ReturnType<typeof vi.fn> }> = [];
const animate = vi.fn((..._a: unknown[]) => {
  const a = { pause: vi.fn(), cancel: vi.fn(), effect: { getComputedTiming: () => ({ progress: 0.5 }), getKeyframes: () => [{ transform: 'scaleX(1)' }] } };
  anims.push(a);
  return a as unknown as Animation;
});
const original = Element.prototype.animate;
let hidden = false;

beforeEach(() => {
  vi.useFakeTimers();
  anims.length = 0;
  animate.mockClear();
  Element.prototype.animate = animate as unknown as typeof Element.prototype.animate;
  hidden = false;
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (hidden ? 'hidden' : 'visible') });
});
afterEach(() => {
  cleanup();
  Element.prototype.animate = original;
  vi.useRealTimers();
});

const bar = () => document.querySelector<HTMLElement>('.ch-toast__clock');
const drains = () => animate.mock.calls.filter((c) => (c as unknown as Call)[0].some((k) => String(k.transform ?? '').startsWith('scaleX')));

/** L3 (motion audit 2026-12-03): an Undo's time left drains along the toast's foot and stops whenever the toast is in use. */
describe('the undo countdown', () => {
  it('a toast with an action drains its bar over its whole life, linearly, by scaleX', () => {
    render(<ToastProvider><Raise input={{ title: 'Removed', action: { label: 'Undo', run: vi.fn() } }} /></ToastProvider>);
    fireEvent.click(screen.getByRole('button', { name: 'Raise' }));
    expect(bar()).not.toBeNull();
    const [frames, opts] = drains()[0] as unknown as Call;
    expect(frames).toEqual([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }]);
    expect(opts).toMatchObject({ duration: CH_TOAST_ACTION_MS, easing: 'linear' });
  });

  it('a plain confirmation and an error have no bar', () => {
    render(<ToastProvider><Raise input={{ title: 'Saved' }} /><Raise input={{ title: 'Failed', tone: 'error', action: { label: 'Try again', run: vi.fn() } }} /></ToastProvider>);
    for (const b of screen.getAllByRole('button', { name: 'Raise' })) fireEvent.click(b);
    expect(bar()).toBeNull();
  });

  it('a press pauses the bar; letting go drains what is really left from where it stood', () => {
    render(<ToastProvider><Raise input={{ title: 'Removed', action: { label: 'Undo', run: vi.fn() } }} /></ToastProvider>);
    fireEvent.click(screen.getByRole('button', { name: 'Raise' }));
    act(() => vi.advanceTimersByTime(4000));
    const undo = screen.getByRole('button', { name: 'Undo' });
    fireEvent.pointerDown(undo, { button: 0, isPrimary: true, pointerId: 1 });
    expect(anims[0]!.pause).toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(30_000));
    expect(screen.getByText('Removed')).toBeTruthy();
    act(() => void window.dispatchEvent(Object.assign(new MouseEvent('pointerup'), { pointerId: 1 })));
    const again = drains()[1] as unknown as Call;
    expect(again[0]).toEqual([{ transform: 'scaleX(0.5)' }, { transform: 'scaleX(0)' }]);
    expect(again[1].duration).toBe(CH_TOAST_ACTION_MS - 4000);
  });

  it('a hidden tab holds the clock and the bar', () => {
    render(<ToastProvider><Raise input={{ title: 'Removed', action: { label: 'Undo', run: vi.fn() } }} /></ToastProvider>);
    fireEvent.click(screen.getByRole('button', { name: 'Raise' }));
    hidden = true;
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    expect(anims[0]!.pause).toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(60_000));
    expect(screen.getByText('Removed')).toBeTruthy();
    hidden = false;
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    act(() => vi.advanceTimersByTime(CH_TOAST_ACTION_MS));
    expect(screen.queryByText('Removed')).toBeNull();
  });
});

describe('the Messages pill', () => {
  it('holds a done line 3 to 4 seconds, long enough to read (it was 1.7 s)', () => {
    expect(PILL_DONE_MS).toBeGreaterThanOrEqual(3000);
    expect(PILL_DONE_MS).toBeLessThanOrEqual(4000);
  });
});
