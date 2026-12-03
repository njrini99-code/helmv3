import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { LazyMotion, domAnimation } from 'motion/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Article XVII (component behaviour audit, 3 Dec 2026), menu rows. Reference: React Aria Menu (arrows, Home, End and
 * type-ahead; a disabled item is skipped the same way by every key, so the arrows never stop on it), Apple context menus
 * (one long-press duration). Matrix rows M1-M5. Type-ahead (menu-type-ahead.test.tsx), Escape's focus return
 * (menu-back-and-tip.test.tsx) and right-click, Shift+F10 and the long press opening one menu (context-menu.test.tsx)
 * are already guarded where they live.
 */

vi.mock('../../lib/haptics', () => ({ haptic: vi.fn() }));
vi.mock('../../lib/use-phone', () => ({ useChPhone: () => false }));
vi.mock('../../lib/track', () => ({ chReport: vi.fn(), chTrail: vi.fn() }));
vi.mock('@/hooks/golf/use-appearance-preferences', () => ({ useAppearancePreferences: () => ({ showAnimations: true, updatePreferences: vi.fn() }) }));

import { CTX_HOLD_MS } from '../ContextMenu';
import { Menu, type MenuItem } from '../Menu';
import { PEEK_HOLD_MS } from '../Peek';
import { HOLD_MS as BUBBLE_HOLD_MS } from '../../screens/messages/overlays/bubble-actions';
import { CH_LONG_PRESS_MS, CH_PEEK_HOLD_MS } from '../../lib/gesture-rules';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(async () => {
  await act(async () => {
    vi.runOnlyPendingTimers();
  });
  cleanup();
  vi.useRealTimers();
});

function open(items: MenuItem[]) {
  render(
    <LazyMotion features={domAnimation}>
      <div className="ch-root" data-ui="clubhouse">
        <Menu label="Round" items={items} trigger={(t) => <button type="button" {...t}>Round actions</button>} />
      </div>
    </LazyMotion>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Round actions' }));
  act(() => vi.runOnlyPendingTimers());
  return screen.getByRole('menu', { name: 'Round' });
}
const key = (k: string) => fireEvent.keyDown(document.activeElement!, { key: k });
const at = () => document.activeElement?.textContent;

describe('Menu keys and disabled rows (M1-M3, React Aria Menu)', () => {
  const items: MenuItem[] = [
    { label: 'Open', onSelect: () => {} },
    { label: 'Share', onSelect: () => {}, disabled: true, caption: 'Only the head coach can share' },
    { label: 'Rename', onSelect: () => {} },
    { label: 'Archive', onSelect: () => {}, disabled: true },
  ];

  it('M1 the arrows step over a disabled row and never stop on one', () => {
    open(items);
    key('ArrowDown');
    expect(at()).toBe('Open');
    key('ArrowDown');
    expect(at()).toBe('Rename');
    key('ArrowDown');
    expect(at()).toBe('Open');
    key('ArrowUp');
    expect(at()).toBe('Rename');
  });

  it('M2 Home and End go to the first and last row that can be picked', () => {
    open(items);
    key('End');
    expect(at()).toBe('Rename');
    key('Home');
    expect(at()).toBe('Open');
  });

  it('M3 a menu that starts with a disabled row: the down arrow from the menu lands on the first live one', () => {
    open([{ label: 'Share', onSelect: () => {}, disabled: true }, { label: 'Rename', onSelect: () => {} }]);
    key('ArrowDown');
    expect(at()).toBe('Rename');
    key('ArrowDown');
    expect(at()).toBe('Rename');
  });
});

describe('one place for the long presses (M4, Apple context menus, React Aria useLongPress)', () => {
  // Every hold reads its length from lib/gesture-rules.ts, none hard-coded. The row menu waits 500 ms; the peek, a message
  // bubble and Send keep the owner-set 450 ms. Making them one length is the owner's call (open question Q2).
  it('M4 the row menu, the peek and a message bubble take their hold from the shared constants', () => {
    expect(CTX_HOLD_MS).toBe(CH_LONG_PRESS_MS);
    expect(PEEK_HOLD_MS).toBe(CH_PEEK_HOLD_MS);
    expect(BUBBLE_HOLD_MS).toBe(CH_PEEK_HOLD_MS);
  });
  it('M4b no hold duration is written as a bare number in the files that start one', () => {
    for (const file of ['ui/ContextMenu.tsx', 'ui/Peek.tsx', 'screens/messages/overlays/bubble-actions.tsx', 'screens/messages/inbox/row-menu.tsx', 'screens/messages/NotifyAnyway.tsx']) {
      const src = readFileSync(join(process.cwd(), 'src/clubhouse', file), 'utf8');
      expect(src, file).not.toMatch(/HOLD_MS\s*=\s*\d/);
    }
  });
});
