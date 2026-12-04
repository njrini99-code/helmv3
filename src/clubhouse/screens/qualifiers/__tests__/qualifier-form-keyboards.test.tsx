import { LazyMotion, domAnimation } from 'motion/react';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { previewCreateForm } from '../../../preview/fixtures-qualifiers';
import { expectDeclaredKeyboards, expectDigitPad, expectKeyboard, onTouchKeyboard } from '../../../ui/__tests__/keyboard-fields';
import { ToastProvider } from '../../../ui/Toast';
import { QualifierForm } from '../QualifierForm';
import type { ChQWrites } from '../writes';
import '../../../__tests__/dialog-polyfill';

// The mocks of src/clubhouse/__tests__/qualifier-f06.test.tsx, which mounts this form.
vi.mock('../../../lib/haptics', () => ({ haptic: vi.fn() }));
vi.mock('../../../lib/track', () => ({ chReport: vi.fn(), chTrail: vi.fn(), chTagSession: vi.fn() }));
vi.mock('../../../lib/track-server', () => ({ chLogServer: vi.fn() }));
vi.mock('@/hooks/golf/use-appearance-preferences', () => ({ useAppearancePreferences: () => ({ showAnimations: true, updatePreferences: vi.fn() }) }));
const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), back: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router, usePathname: () => '/golf/dashboard/qualifiers' }));
vi.mock('@/lib/supabase/client', () => ({ createClient: () => ({ channel: vi.fn(), removeChannel: vi.fn() }) }));
vi.mock('@/app/golf/actions/qualifier-actions', () => ({ createGolfQualifier: vi.fn(), setQualifierRoundCourses: vi.fn(), updateGolfQualifierDetails: vi.fn(), updateQualifierStatus: vi.fn() }));
vi.mock('@/app/golf/actions/qualifier-setup', () => ({ setQualifierEntrants: vi.fn(), setQualifierSquadSize: vi.fn() }));
vi.mock('@/app/golf/actions/qualifier-rules', () => ({ saveQualifierRules: vi.fn() }));
vi.mock('@/app/golf/actions/course-library', () => ({ getCourseDetail: vi.fn(), getTeamSavedCourses: vi.fn(), listCoursesStrict: vi.fn() }));

// Layer 3 of the input-keyboards test method (2026-12-03): the qualifier form's keyboards, and Return doing what its key says.
beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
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

function wrap(node: ReactNode) {
  return render(
    <LazyMotion features={domAnimation}>
      <ToastProvider>
        <div className="ch-root" data-ui="clubhouse">
          {node}
        </div>
      </ToastProvider>
    </LazyMotion>,
  );
}
const fakeWrites = () => ({
  create: vi.fn<ChQWrites['create']>(async () => ({ success: true, data: { qualifierId: 'q-new' } })),
  saveEdit: vi.fn<ChQWrites['saveEdit']>(async () => ({ success: true })),
  saveRules: vi.fn<ChQWrites['saveRules']>(async () => ({ success: true })),
  setStatus: vi.fn<ChQWrites['setStatus']>(async () => ({ success: true })),
  courses: vi.fn<ChQWrites['courses']>(async () => []),
  tees: vi.fn<ChQWrites['tees']>(async () => []),
  saveExemptions: vi.fn<NonNullable<ChQWrites['saveExemptions']>>(async () => ({ success: true })),
});

const data = previewCreateForm();
const base = { ...data.initial, name: 'Fall qualifier', startDate: '2026-10-19', rounds: '3', squad: '5', picks: '1', playerIds: data.initial.playerIds };
const draw = (writes = fakeWrites()) => {
  wrap(<QualifierForm data={{ ...data, initial: base }} writes={writes} />);
  const form = (screen.getByLabelText('Qualifier name') as HTMLInputElement).form!;
  return { writes, form };
};

// These forms are typed on a phone: Return's labelled behaviour is a touch keyboard's (a desk's Enter is the browser's).
onTouchKeyboard();

describe('the qualifier form · keyboards', () => {
  it('rounds, squad and picks open the digit pad; the name and course text; the notes are notes', () => {
    const { form } = draw();
    expectDeclaredKeyboards(form);
    expectDigitPad(screen.getByLabelText('Rounds'));
    expectDigitPad(screen.getByLabelText('Squad size'));
    expectDigitPad(screen.getByLabelText('Coach’s picks'));
    expectKeyboard(screen.getByLabelText('Qualifier name'), { inputMode: 'text', type: 'text' });
    expectKeyboard(document.getElementById('qf-course')!, { inputMode: 'text', type: 'text' });
    expectKeyboard(screen.getByLabelText(/^Description/), { inputMode: 'text', enterKeyHint: 'enter' });
  });

  it.each(['Qualifier name', 'Rounds', 'Course', 'Squad size', 'Coach’s picks'])('%s reads Done, and its Return creates the qualifier once (92002)', async (label) => {
    const u = user();
    const { writes, form } = draw();
    const submits = vi.fn();
    form.addEventListener('submit', submits);
    const field = label === 'Course' ? document.getElementById('qf-course')! : screen.getByLabelText(label);
    expectKeyboard(field, { enterKeyHint: 'done' });
    await u.click(field);
    await u.keyboard('{Enter}');
    await flush();
    expect(submits).toHaveBeenCalledTimes(1);
    expect(writes.create).toHaveBeenCalledTimes(1);
  });

  it('Return in the description starts a new line and submits nothing', async () => {
    const u = user();
    const { writes } = draw();
    const desc = screen.getByLabelText(/^Description/) as HTMLTextAreaElement;
    await u.click(desc);
    await u.keyboard('Two days{Enter}Best two count');
    expect(desc.value).toContain('Two days\nBest two count');
    await flush();
    expect(writes.create).not.toHaveBeenCalled();
  });

  it('Done on an exempt player’s reason creates the qualifier once', async () => {
    const u = user();
    const { writes, form } = draw();
    const submits = vi.fn();
    form.addEventListener('submit', submits);
    const first = data.players[0]!;
    await u.click(screen.getByRole('checkbox', { name: `Exempt ${first.name}` }));
    const why = screen.getByLabelText(`Why ${first.name} is exempt`);
    expectKeyboard(why, { inputMode: 'text', enterKeyHint: 'done' });
    await u.click(why);
    await u.keyboard('Conference champion{Enter}');
    await flush();
    expect(submits).toHaveBeenCalledTimes(1);
    expect(writes.create).toHaveBeenCalledTimes(1);
    expect(writes.saveExemptions).toHaveBeenCalledTimes(1);
  });
});
