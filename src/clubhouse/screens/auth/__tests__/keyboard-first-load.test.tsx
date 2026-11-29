import { act, cleanup, render } from '@testing-library/react';
import { useLayoutEffect, useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The phone's first load (2026-11-29). A field tapped before the page had hydrated kept focus, but its focusin went by
 * before anything listened: the sheet never rose, and the keyboard came up over Password and Sign in. And the course's
 * first mount, landing in the first tap, froze the sheet's rise for a beat before it jumped the rest of the way.
 */

vi.mock('../../../lib/track', () => ({ chReport: vi.fn() }));
vi.mock('../../../lib/use-phone', () => ({ useChPhone: () => true }));
vi.mock('../use-hour', () => ({ useSkyHour: () => 12, useLocalHour: () => 12 }));
vi.mock('next/dynamic', () => ({ default: () => () => <div data-testid="course" /> }));

import { SceneMount } from '../SceneMount';
import { useKeyboardLift } from '../use-keyboard-lift';

/** The field takes focus before the lift's listener is attached, as a tap that landed before hydration does. */
function EarlyField() {
  const el = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => el.current?.focus(), []);
  return <input ref={el} type="email" aria-label="Email" />;
}
function Sheet() {
  const panel = useRef<HTMLElement>(null);
  useKeyboardLift(panel);
  return (
    <main ref={panel}>
      <EarlyField />
    </main>
  );
}

beforeEach(() => {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: true, media: query, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false, onchange: null }));
});
afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('the phone sheet on a first load', () => {
  it('rises for a field that already had focus when the page hydrated', () => {
    const root = document.createElement('div');
    root.className = 'ch-au';
    document.body.appendChild(root);
    const { getByLabelText } = render(<Sheet />, { container: root });
    expect(getByLabelText('Email')).toHaveFocus();
    expect(root.dataset.kb).toBe('up');
  });

  it('holds a course that has not loaded while a field takes focus, then draws it once the sheet has settled', () => {
    vi.useFakeTimers();
    const root = document.createElement('div');
    root.className = 'ch-au';
    document.body.appendChild(root);
    const input = document.createElement('input');
    root.appendChild(input);
    const { queryByTestId } = render(<SceneMount />, { container: root.appendChild(document.createElement('div')) });
    expect(queryByTestId('course')).not.toBeNull();
    act(() => input.focus());
    expect(queryByTestId('course')).toBeNull();
    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(queryByTestId('course')).not.toBeNull();
  });
});
