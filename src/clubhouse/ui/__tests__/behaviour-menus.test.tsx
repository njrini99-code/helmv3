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

describe('one long press (M4, Apple context menus, React Aria useLongPress)', () => {
  it('M4 the row menu, the peek and a message bubble wait the same time for a held finger', () => {
    expect(new Set([CTX_HOLD_MS, PEEK_HOLD_MS, BUBBLE_HOLD_MS]).size).toBe(1);
  });
});
