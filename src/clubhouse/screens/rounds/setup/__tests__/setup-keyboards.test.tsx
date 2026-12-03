import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PREVIEW_SETUP_COURSES, PREVIEW_SETUP_TEES } from '../../../../preview/fixtures-setup';
import { expectDeclaredKeyboards, expectDigitPad, expectKeyboard, onTouchKeyboard } from '../../../../ui/__tests__/keyboard-fields';
import { ToastProvider } from '../../../../ui/Toast';
import { AddCourseSheet } from '../AddCourseSheet';
import { CoursePicker } from '../CoursePicker';
import { HoleConfig } from '../HoleConfig';
import { blankHoles, type ChSetupHole } from '../shape';
import '../../../../__tests__/dialog-polyfill';

vi.mock('../../../../lib/haptics', () => ({ haptic: vi.fn() }));

// Layer 3 of the input-keyboards test method (2026-12-03): round setup's scorecard, Add a course and the course search.
beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
afterEach(() => {
  act(() => vi.runOnlyPendingTimers());
  vi.useRealTimers();
  cleanup();
});
const user = () => userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

// These forms are typed on a phone: Return's labelled behaviour is a touch keyboard's (a desk's Enter is the browser's).
onTouchKeyboard();

describe('the scorecard · hole yardages', () => {
  function Card({ count }: { count: 9 | 18 }) {
    const [holes, setHoles] = useState<ChSetupHole[]>(() => blankHoles(18));
    return <HoleConfig holes={holes} baseline={null} count={count} nine="front" onHoles={setHoles} onNine={() => {}} />;
  }

  it('each yardage opens the digit pad; Next goes hole to hole, across the turn, and the last reads Done', async () => {
    const u = user();
    render(<Card count={18} />);
    const card = screen.getByRole('region', { name: 'Scorecard' });
    expectDeclaredKeyboards(card);
    for (let n = 1; n <= 18; n++) expectDigitPad(within(card).getByLabelText(`Hole ${n} yardage`));
    await u.click(within(card).getByLabelText('Hole 1 yardage'));
    await u.keyboard('380{Enter}');
    expect(document.activeElement).toBe(within(card).getByLabelText('Hole 2 yardage'));
    await u.click(within(card).getByLabelText('Hole 9 yardage'));
    await u.keyboard('{Enter}');
    expect(document.activeElement).toBe(within(card).getByLabelText('Hole 10 yardage'));
    const last = within(card).getByLabelText('Hole 18 yardage');
    await u.click(last);
    expect(last.getAttribute('enterkeyhint')).toBe('done');
    await u.keyboard('{Enter}');
    expect(document.activeElement).not.toBe(last);
    expect((within(card).getByLabelText('Hole 1 yardage') as HTMLInputElement).value).toBe('380');
  });
});

describe('Add a course', () => {
  const draw = () => {
    const onDone = vi.fn();
    render(
      <ToastProvider>
        <AddCourseSheet open onClose={vi.fn()} onDone={onDone} />
      </ToastProvider>,
    );
    const sheet = screen.getByRole('dialog');
    const next = () => within(sheet).getByRole('button', { name: /Next|Use this course/ });
    return { sheet, next, onDone };
  };

  it('names: text keyboards, Next from the name to the city to the state, the state reads Done', async () => {
    const u = user();
    const { sheet, onDone } = draw();
    expectDeclaredKeyboards(sheet);
    const name = within(sheet).getByLabelText('Course name');
    const city = within(sheet).getByLabelText('City');
    const state = within(sheet).getByLabelText('State');
    for (const el of [name, city, state]) expectKeyboard(el, { inputMode: 'text', type: 'text' });
    await u.click(name);
    await u.keyboard('Chapel Ridge GC{Enter}');
    expect(document.activeElement).toBe(city);
    await u.keyboard('Pittsboro{Enter}');
    expect(document.activeElement).toBe(state);
    expect(state.getAttribute('enterkeyhint')).toBe('done');
    await u.keyboard('NC{Enter}');
    expect(document.activeElement).not.toBe(state);
    expect(onDone).not.toHaveBeenCalled();
  });

  it('tee: the rating opens the decimal pad, the slope the digit pad; Next walks tee name → rating → slope', async () => {
    const u = user();
    const { sheet, next } = draw();
    await u.type(within(sheet).getByLabelText('Course name'), 'Chapel Ridge GC');
    await u.click(next());
    expectDeclaredKeyboards(sheet);
    const tee = within(sheet).getByLabelText('Tee name');
    const rating = within(sheet).getByLabelText('Course rating (optional)');
    const slope = within(sheet).getByLabelText('Slope (optional)');
    expectKeyboard(tee, { inputMode: 'text' });
    expectDigitPad(rating, true);
    expectDigitPad(slope);
    await u.click(tee);
    await u.keyboard('Blue{Enter}');
    expect(document.activeElement).toBe(rating);
    await u.keyboard('72.8{Enter}');
    expect(document.activeElement).toBe(slope);
    expect(slope.getAttribute('enterkeyhint')).toBe('done');
    expect((rating as HTMLInputElement).value).toBe('72.8');
  });

  it('holes: the yardages open the digit pad', async () => {
    const u = user();
    const { sheet, next } = draw();
    await u.type(within(sheet).getByLabelText('Course name'), 'Chapel Ridge GC');
    await u.click(within(sheet).getByRole('radio', { name: '9 holes' }));
    await u.click(next());
    await u.click(within(sheet).getByRole('radio', { name: 'Blue' }));
    await u.click(next());
    expectDeclaredKeyboards(sheet);
    for (let n = 1; n <= 9; n++) expectDigitPad(within(sheet).getByLabelText(`Hole ${n} yardage`));
    await u.click(within(sheet).getByLabelText('Hole 1 yardage'));
    await u.keyboard('301{Enter}');
    expect(document.activeElement).toBe(within(sheet).getByLabelText('Hole 2 yardage'));
  });
});

describe('the course search', () => {
  it('opens the search keyboard, and Search puts it away without picking a course', async () => {
    const u = user();
    const onPick = vi.fn();
    const ports = {
      listCourses: vi.fn(() => Promise.resolve({ ok: true as const, data: PREVIEW_SETUP_COURSES })),
      listTees: vi.fn((id: string) => Promise.resolve({ ok: true as const, data: PREVIEW_SETUP_TEES[id] ?? [] })),
    };
    render(
      <ToastProvider>
        <CoursePicker open onClose={vi.fn()} ports={ports} initialCourse={null} onPick={onPick} />
      </ToastProvider>,
    );
    const sheet = screen.getByRole('dialog');
    const search = within(sheet).getByRole('searchbox', { name: 'Search courses' });
    expectDeclaredKeyboards(sheet);
    expectKeyboard(search, { type: 'search', inputMode: 'search', enterKeyHint: 'search', autoCapitalize: 'none' });
    await u.click(search);
    await u.keyboard('Finley{Enter}');
    expect(document.activeElement).not.toBe(search);
    expect((search as HTMLInputElement).value).toBe('Finley');
    expect(onPick).not.toHaveBeenCalled();
  });
});
