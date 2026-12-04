import { LazyMotion, domAnimation } from 'motion/react';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import '../../../__tests__/dialog-polyfill';

/**
 * A discarded unfinished round leaves through ui/ListPresence (motion audit 2026-12-03, Lane 4's remove): it stays in place,
 * marked leaving and out of reach, while it fades and shrinks to .96, then unmounts and the rounds below close the gap. And
 * Home's agenda link underlines on hover only where a pointer hovers.
 */
const prefs = vi.hoisted(() => ({ showAnimations: true }));
vi.mock('../../../lib/haptics', () => ({ haptic: vi.fn() }));
vi.mock('../../../lib/track', () => ({ chReport: vi.fn(), chTrail: vi.fn(), chTagSession: vi.fn() }));
vi.mock('../../../lib/use-refresh', () => ({ useRefresh: () => ({ refresh: vi.fn(), refreshing: false }) }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), back: vi.fn() }), usePathname: () => '/golf/dashboard/rounds', useSearchParams: () => new URLSearchParams() }));
vi.mock('@/hooks/golf/use-appearance-preferences', () => ({ useAppearancePreferences: () => prefs }));
vi.mock('@/app/golf/actions/round-partial', () => ({ deleteInProgressRound: vi.fn() }));
vi.mock('@/lib/utils/emergency-save', () => ({ clearEmergencySave: vi.fn(), markRoundDiscarded: vi.fn() }));

import { PREVIEW_ROUNDS_MANY } from '../../../preview/fixtures-rounds';
import { ToastProvider } from '../../../ui/Toast';
import { RoundsLibrary } from '../RoundsLibrary';

const discard = vi.fn(() => Promise.resolve({ success: true }));
beforeEach(() => {
  discard.mockClear();
  prefs.showAnimations = true;
  vi.mocked(window.matchMedia).mockImplementation(
    (query: string) => ({ matches: query.includes('hover: hover'), media: query, onchange: null, addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn() }) as unknown as MediaQueryList,
  );
});
afterEach(() => cleanup());

const tree = (
  <LazyMotion features={domAnimation}>
    <ToastProvider>
      <div className="ch-root" data-ui="clubhouse">
        <RoundsLibrary data={PREVIEW_ROUNDS_MANY} playerId="p1" writes={{ discard }} />
      </div>
    </ToastProvider>
  </LazyMotion>
);
const rows = () => [...document.querySelectorAll<HTMLElement>('.ch-rd-more li')];

async function discardFirst() {
  const user = userEvent.setup();
  render(tree);
  expect(rows()).toHaveLength(2);
  const first = rows()[0]!;
  const course = first.querySelector('b')!.textContent!;
  await user.click(first.querySelector<HTMLButtonElement>('.ch-rd-more__discard')!);
  await user.click(await screen.findByRole('button', { name: 'Discard round' }));
  await waitFor(() => expect(discard).toHaveBeenCalledTimes(1));
  return { first, course };
}

describe('Rounds: a discarded round leaves in place', () => {
  it('first paint is still: the rows carry no list styling', () => {
    render(tree);
    for (const r of rows()) {
      expect(r.style.opacity).toBe('');
      expect(r.style.transform).toBe('');
      expect(r.hasAttribute('data-leaving')).toBe(false);
    }
  });

  it('stays mounted, marked leaving and hidden, while it goes; then unmounts and the next round takes its place', async () => {
    const { first, course } = await discardFirst();
    await waitFor(() => expect(first.hasAttribute('data-leaving')).toBe(true));
    expect(first.getAttribute('aria-hidden')).toBe('true');
    await waitFor(() => expect(rows()).toHaveLength(1), { timeout: 3000 });
    expect(rows()[0]!.textContent).not.toContain(course);
  });

  it('with Animations off it goes at once', async () => {
    prefs.showAnimations = false;
    const { first } = await discardFirst();
    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(first.isConnected).toBe(false);
  });
});

describe('Home: hover rules only where a pointer hovers', () => {
  it('the agenda link underlines on hover inside (hover: hover) and (pointer: fine) only', () => {
    const css = readFileSync(join(process.cwd(), 'src/clubhouse/styles/home.css'), 'utf8');
    expect(css).toMatch(/@media \(hover: hover\) and \(pointer: fine\) \{\s*\.ch-h-agenda__open:hover \{/);
    expect(css.replace(/@media \(hover: hover\) and \(pointer: fine\) \{\s*\.ch-h-agenda__open:hover \{[^}]*\}\s*\}/, '')).not.toMatch(/\.ch-h-agenda__open:hover/);
  });
});
