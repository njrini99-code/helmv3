import { describe, expect, it } from 'vitest';

/**
 * Article XVII (component behaviour audit, 3 Dec 2026): the decisions a drag makes as the finger lets go, as pure rules
 * table-tested here, since jsdom cannot drag. References: Vaul (a sheet closes past 25% of its height or on a flick faster
 * than 0.4 px/ms), Sonner (a toast swiped toward its edge), UISwitch (a dragged thumb lands on the side it is nearer).
 * Matrix rows G1-G5.
 */

import {
  CH_LONG_PRESS_MS,
  CH_PEEK_HOLD_MS,
  CH_SHEET_CLOSE_FRACTION,
  CH_SHEET_FLICK_PX_PER_MS,
  CH_TOAST_MIN_MS,
  sheetDragCloses,
  switchDragLands,
  toastSwipeDismisses,
} from '../gesture-rules';

describe('one place for the shared numbers (G1)', () => {
  it('G1 a row menu and a peek wait the one long press, 450 ms (B7), a toast stays at least 5 s, a sheet closes at 25% or 0.4 px/ms', () => {
    expect(CH_LONG_PRESS_MS).toBe(450);
    expect(CH_PEEK_HOLD_MS).toBe(450);
    expect(CH_TOAST_MIN_MS).toBe(5000);
    expect(CH_SHEET_CLOSE_FRACTION).toBe(0.25);
    expect(CH_SHEET_FLICK_PX_PER_MS).toBe(0.4);
  });
});

describe('a sheet let go (G2, Vaul)', () => {
  it.each([
    // offset px, sheet height px, speed px/ms, closes
    [99, 400, 0, false],
    [101, 400, 0, true],
    [40, 400, 0.5, true],
    [40, 400, 0.39, false],
    [8, 400, 2, false],
    [11, 400, 0.41, true],
    [-30, 400, 3, false],
    [79, 0, 0, false],
    [81, 0, 0, true],
  ])('down %ipx of %ipx at %f px/ms: closes %s', (offset, size, speed, closes) => {
    expect(sheetDragCloses({ offset, size, speed })).toBe(closes);
  });

  it('the Messages sheet closes past a third (MSG-407), and the flick is the same', () => {
    expect(sheetDragCloses({ offset: 120, size: 400, speed: 0, fraction: 1 / 3 })).toBe(false);
    expect(sheetDragCloses({ offset: 134, size: 400, speed: 0, fraction: 1 / 3 })).toBe(true);
    expect(sheetDragCloses({ offset: 20, size: 400, speed: 0.5, fraction: 1 / 3 })).toBe(true);
  });
});

describe('a toast let go (G3, Sonner)', () => {
  it.each([
    [39, 0, false],
    [41, 0, true],
    [12, 0.6, true],
    [12, 0.49, false],
    [9, 3, false],
    [-12, 3, false],
  ])('%ipx toward its edge at %f px/ms: dismissed %s', (offset, speed, gone) => {
    expect(toastSwipeDismisses(offset, speed)).toBe(gone);
  });
});

describe('a switch thumb let go (G4, UISwitch)', () => {
  it.each([
    // was on, finger dx, moved, lands on
    [false, 3, false, false],
    [false, 8, true, false],
    [false, 9, true, true],
    [false, 40, true, true],
    [true, -9, true, false],
    [true, -8, true, true],
    [true, 30, true, true],
  ])('from %s, %ipx: a drag %s, lands %s', (from, dx, moved, on) => {
    const r = switchDragLands(from, dx);
    expect(r.moved).toBe(moved);
    expect(r.on).toBe(on);
  });

  it('the thumb never leaves its track', () => {
    expect(switchDragLands(false, 400).at).toBe(17);
    expect(switchDragLands(true, -400).at).toBe(0);
  });
});
