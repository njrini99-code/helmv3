import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { expectDeclaredKeyboards, expectDigitPad, expectKeyboard, onTouchKeyboard } from '../../../ui/__tests__/keyboard-fields';
import { GoalSheet } from '../GoalSheet';
import '../../../__tests__/dialog-polyfill';

const createGoal = vi.hoisted(() => vi.fn());
const suggest = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }) }));
vi.mock('@/app/golf/actions/v3/goals', () => ({ createGoal, suggestGoalTarget: suggest }));
vi.mock('../../../lib/haptics', () => ({ haptic: vi.fn() }));
vi.mock('../../../ui/Toast', async (orig) => ({ ...(await orig<typeof import('../../../ui/Toast')>()), useToast: () => vi.fn(), useDelayedToast: () => () => () => {} }));

// Layer 3 of the input-keyboards test method (2026-12-03): Set a goal's target, the decimal pad, and Done starting the goal.
beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  createGoal.mockReset().mockResolvedValue({ success: true });
  suggest.mockReset().mockResolvedValue({ ok: true, hasStanding: false, baseline: null, suggested_target: null, unit: 'strokes' });
});
afterEach(() => {
  act(() => vi.runOnlyPendingTimers());
  vi.useRealTimers();
  cleanup();
});
const user = () => userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
const flush = async () => {
  for (let i = 0; i < 3; i++) {
    await act(async () => {
      vi.runOnlyPendingTimers();
      await Promise.resolve();
    });
  }
};

async function draw() {
  const onClose = vi.fn();
  render(<GoalSheet open onClose={onClose} />);
  await flush();
  const sheet = screen.getByRole('dialog');
  const target = within(sheet).getByLabelText('Target') as HTMLInputElement;
  return { sheet, target, onClose };
}

// These forms are typed on a phone: Return's labelled behaviour is a touch keyboard's (a desk's Enter is the browser's).
onTouchKeyboard();

describe('Set a goal · the target', () => {
  it('opens the decimal pad and its key reads Done', async () => {
    const { sheet, target } = await draw();
    expectDeclaredKeyboards(sheet);
    expectDigitPad(target, true);
    expectKeyboard(target, { enterKeyHint: 'done', autoComplete: 'off' });
  });

  it('Done starts the goal once', async () => {
    const u = user();
    const { target, onClose } = await draw();
    const submits = vi.fn();
    target.form!.addEventListener('submit', submits);
    await u.click(target);
    await u.keyboard('0.5{Enter}');
    await flush();
    expect(submits).toHaveBeenCalledTimes(1);
    expect(createGoal).toHaveBeenCalledTimes(1);
    expect(createGoal.mock.calls[0]![0]).toMatchObject({ target_value: 0.5, target_source: 'manual' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('Done with no target starts nothing and keeps the field', async () => {
    const u = user();
    const { target } = await draw();
    await u.click(target);
    await u.keyboard('{Enter}');
    await flush();
    expect(createGoal).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(target);
    expect(target.getAttribute('aria-invalid')).toBe('true');
  });
});
