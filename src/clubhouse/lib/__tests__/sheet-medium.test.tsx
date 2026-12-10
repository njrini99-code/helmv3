import { act, cleanup, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * CB-2 (owner pick, 3 Dec 2026): "Sheet detents: the event editor opens at medium so the day it clashes with stays in
 * view." A phone sheet with `mediumDetent` opens at medium (half the screen showing, the dim lighter, its footer at the
 * foot of the screen); a drag lands on medium or large or closes, by one rule (sheetDetentLands) table-tested here as the
 * 25%-or-0.4 px/ms close rule is (gesture-rules.test.ts), since jsdom cannot drag; dragging up or focusing a text field
 * takes it to large; a close its owner refuses (unsaved changes) goes back to medium. Every other sheet is unchanged.
 */

const phone = vi.hoisted(() => ({ on: true }));
vi.mock('../use-phone', () => ({ useChPhone: () => phone.on }));
vi.mock('../haptics', () => ({ haptic: vi.fn(), hapticScrub: vi.fn() }));
vi.mock('../track', () => ({ chReport: vi.fn(), chTrail: vi.fn() }));
vi.mock('@/hooks/golf/use-appearance-preferences', () => ({ useAppearancePreferences: () => ({ showAnimations: true, updatePreferences: vi.fn() }) }));

import '../../__tests__/dialog-polyfill';
import { CH_SHEET_MEDIUM_DIM, CH_SHEET_MEDIUM_MIN_PX, CH_SHEET_MEDIUM_SHARE } from '../gesture-rules';
import { chDetentScrimAt, chScrimAt, chScrimRest, sheetDetentLands, sheetMediumOffset } from '../sheet-drag';
import { Modal } from '../../ui/Modal';
import { cssValue } from '@/test/css-value';

describe('the numbers (G1: one place)', () => {
  it('medium shows half the screen, needs 120px below full height to exist, and dims at 0.4', () => {
    expect(CH_SHEET_MEDIUM_SHARE).toBe(0.5);
    expect(CH_SHEET_MEDIUM_MIN_PX).toBe(120);
    expect(CH_SHEET_MEDIUM_DIM).toBe(0.4);
  });
});

describe('sheetMediumOffset', () => {
  it.each([
    // sheet height, screen height, medium's offset (null: no medium)
    [760, 844, 338],
    [542, 844, 120],
    [541, 844, null],
    [400, 844, null],
    [0, 844, null],
    [760, 0, null],
  ])('a %ipx sheet on a %ipx screen: %s', (size, view, offset) => {
    expect(sheetMediumOffset(size, view)).toBe(offset);
  });
});

describe('sheetDetentLands (a 760px sheet, medium at 338: 422px showing)', () => {
  it.each([
    // from, let go at, speed px/ms (+ toward closing), lands
    [338, 338 + 105, 0, 'medium'],
    [338, 338 + 106, 0, 'close'],
    [338, 350, 0.5, 'close'],
    [338, 345, 0.5, 'medium'],
    [338, 300, -0.5, 'large'],
    [338, 400, -0.6, 'medium'],
    [338, 200, 0, 'medium'],
    [338, 150, 0, 'large'],
    [0, 100, 0.5, 'medium'],
    [0, 400, 0.5, 'close'],
    [0, 400, 0, 'medium'],
    [0, -30, -2, 'large'],
    [0, 5, 3, 'large'],
  ] as const)('from %i, let go at %i at %f px/ms: %s', (from, offset, speed, lands) => {
    expect(sheetDetentLands({ offset, size: 760, medium: 338, speed, from })).toBe(lands);
  });
});

describe('chDetentScrimAt', () => {
  it.each([
    // offset, dim
    [-20, 1],
    [0, 1],
    [169, 0.7],
    [338, 0.4],
    [549, 0.2],
    [760, 0],
  ])('at %i: %f', (offset, dim) => {
    expect(chDetentScrimAt(offset, 760, 338)).toBeCloseTo(dim, 5);
  });
  it('a sheet without a medium dims as every sheet does', () => {
    expect(chDetentScrimAt(100, 400, 0)).toBe(chScrimAt(100, 400));
  });
});

// The sheet in a dialog: 760px tall on an 844px screen.
let height: PropertyDescriptor | undefined;
beforeEach(() => {
  vi.useFakeTimers();
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: 844 });
  height = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight');
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get: () => 760 });
});
afterEach(async () => {
  await act(async () => void vi.runOnlyPendingTimers());
  cleanup();
  vi.useRealTimers();
  if (height) Object.defineProperty(HTMLElement.prototype, 'offsetHeight', height);
  phone.on = true;
});

function pointer(type: string, y: number, time: number) {
  const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: 0, clientY: y, button: 0 });
  Object.defineProperties(e, { pointerId: { value: 1 }, timeStamp: { value: time }, isPrimary: { value: true } });
  return e;
}
/** A slow drag on the sheet's header from `y0` to `y1`, let go after resting (no flick). */
function drag(y0: number, y1: number) {
  const head = document.querySelector('.ch-modal__head')!;
  act(() => {
    head.dispatchEvent(pointer('pointerdown', y0, 1000));
    window.dispatchEvent(pointer('pointermove', (y0 + y1) / 2, 1200));
    window.dispatchEvent(pointer('pointermove', y1, 1400));
    window.dispatchEvent(pointer('pointerup', y1, 1600));
  });
}
const frames = () => act(() => void vi.advanceTimersByTime(40));

function Editor({ medium = true, onClose = vi.fn() }: { medium?: boolean; onClose?: () => void }) {
  const [open] = useState(true);
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="New event"
      mediumDetent={medium}
      footer={<button type="button">Publish event</button>}
    >
      <input aria-label="Title" />
      <button type="button" aria-label="Start time">
        3:00 PM
      </button>
    </Modal>
  );
}

const dialog = () => document.querySelector<HTMLDialogElement>('dialog.ch-modal')!;
const foot = () => document.querySelector<HTMLElement>('.ch-modal__foot')!;
const dim = () => dialog().style.getPropertyValue('--ch-scrim-a');

describe('the event editor’s sheet on the phone', () => {
  it('opens at medium: half the screen showing, its footer at the foot of the screen, and a lighter dim', () => {
    render(<Editor />);
    expect(dialog()).toHaveAttribute('data-ch-medium');
    expect(dialog().style.translate).toBe(cssValue('translate', '0 338px'));
    expect(foot().style.translate).toBe(cssValue('translate', '0 -338px'));
    frames();
    expect(chScrimRest(dialog())).toBe(CH_SHEET_MEDIUM_DIM);
    expect(dim()).toBe('0.4');
  });

  it('dragged up from medium it lands at large, the dim full and the footer back in place', () => {
    render(<Editor />);
    frames();
    drag(400, 200);
    expect(dialog().style.translate).toBe('');
    expect(foot().style.translate).toBe('');
    expect(dim()).toBe('1');
    expect(chScrimRest(dialog())).toBe(1);
  });

  it('focusing a text field takes it to large; a picker key leaves it at medium', () => {
    render(<Editor />);
    frames();
    act(() => screen.getByRole('button', { name: 'Start time' }).focus());
    expect(dialog().style.translate).toBe(cssValue('translate', '0 338px'));
    act(() => screen.getByRole('textbox', { name: 'Title' }).focus());
    expect(dialog().style.translate).toBe('');
  });

  it('dragged down past a quarter of what it shows, it asks to close; refused (unsaved changes), it goes back to medium', () => {
    const onClose = vi.fn();
    render(<Editor onClose={onClose} />);
    frames();
    drag(400, 520);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(dialog().style.translate).toBe(cssValue('translate', '0 458px'));
    frames();
    expect(dialog().style.translate).toBe(cssValue('translate', '0 338px'));
    expect(foot().style.translate).toBe(cssValue('translate', '0 -338px'));
    expect(dim()).toBe('0.4');
  });

  it('a short drag down from medium settles back at medium', () => {
    const onClose = vi.fn();
    render(<Editor onClose={onClose} />);
    frames();
    drag(400, 460);
    expect(onClose).not.toHaveBeenCalled();
    expect(dialog().style.translate).toBe(cssValue('translate', '0 338px'));
  });

  it('every other sheet, and the editor on a desk, opens as it always has', () => {
    render(<Editor medium={false} />);
    expect(dialog()).not.toHaveAttribute('data-ch-medium');
    expect(dialog().style.translate).toBe('');
    expect(foot()).not.toHaveAttribute('data-ch-sheet-pin');
    cleanup();
    phone.on = false;
    render(<Editor />);
    expect(dialog()).not.toHaveAttribute('data-ch-medium');
    expect(dialog().style.translate).toBe('');
  });
});
