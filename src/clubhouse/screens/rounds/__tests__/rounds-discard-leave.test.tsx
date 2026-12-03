import { LazyMotion, domAnimation } from 'motion/react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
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

/** Rounds with one round in the hero and exactly one more: discarding that one is the "more" section's last row. */
const ONE_MORE = { ...PREVIEW_ROUNDS_MANY, unfinished: { ...PREVIEW_ROUNDS_MANY.unfinished, list: PREVIEW_ROUNDS_MANY.unfinished.list.slice(0, 2) } };
const oneMore = (
  <LazyMotion features={domAnimation}>
    <ToastProvider>
      <div className="ch-root" data-ui="clubhouse">
        <RoundsLibrary data={ONE_MORE} playerId="p1" writes={{ discard }} />
      </div>
    </ToastProvider>
  </LazyMotion>
);
const section = () => document.querySelector<HTMLElement>('section.ch-rd-more');
const reduceMotion = () =>
  vi.mocked(window.matchMedia).mockImplementation(
    (query: string) => ({ matches: query.includes('reduce') || query.includes('hover: hover'), media: query, onchange: null, addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn() }) as unknown as MediaQueryList,
  );

async function discardLastMore() {
  const user = userEvent.setup();
  render(oneMore);
  expect(rows()).toHaveLength(1);
  const was = section()!;
  await user.click(rows()[0]!.querySelector<HTMLButtonElement>('.ch-rd-more__discard')!);
  await user.click(await screen.findByRole('button', { name: 'Discard round' }));
  await waitFor(() => expect(discard).toHaveBeenCalledTimes(1));
  return was;
}

describe('Rounds: discarding the last of the "more" rounds takes its section out with motion (round 2)', () => {
  it('first paint is still: the section and what follows carry no list styling', () => {
    render(oneMore);
    for (const el of [section()!, document.querySelector<HTMLElement>('.ch-rd-below')!]) {
      expect(el.style.opacity).toBe('');
      expect(el.style.transform).toBe('');
      expect(el.hasAttribute('data-leaving')).toBe(false);
    }
  });

  it('the section leaves through presence: still mounted, marked leaving and hidden, its last row inside it; then it unmounts', async () => {
    const was = await discardLastMore();
    await waitFor(() => expect(was.hasAttribute('data-leaving')).toBe(true));
    expect(was.isConnected).toBe(true);
    expect(was.getAttribute('aria-hidden')).toBe('true');
    expect(was.querySelectorAll('li')).toHaveLength(1);
    // What follows is the same element throughout (it slides up into the room; it is not remounted).
    const below = document.querySelector('.ch-rd-below');
    await waitFor(() => expect(section()).toBeNull(), { timeout: 3000 });
    expect(document.querySelector('.ch-rd-below')).toBe(below);
  });

  it('under Reduce Motion the section is removed at once, with no leave', async () => {
    reduceMotion();
    const was = await discardLastMore();
    await waitFor(() => expect(was.isConnected).toBe(false), { timeout: 120 });
  });

  it('with Animations off the section is removed at once', async () => {
    prefs.showAnimations = false;
    const was = await discardLastMore();
    await waitFor(() => expect(was.isConnected).toBe(false), { timeout: 120 });
  });

  it('discarding the hero round moves the next one up: the section goes at once, never leaving beside the same round in the hero', async () => {
    const user = userEvent.setup();
    render(oneMore);
    const moving = rows()[0]!.querySelector('b')!.textContent!;
    const was = section()!;
    fireEvent.contextMenu(document.querySelector('.ch-rd-unf')!, { clientX: 300, clientY: 300 });
    await user.click(screen.getByRole('menuitem', { name: 'Discard round' }));
    await user.click(await screen.findByRole('button', { name: 'Discard round' }));
    await waitFor(() => expect(discard).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(was.isConnected).toBe(false), { timeout: 120 });
    expect(document.querySelector('.ch-rd-unf')!.textContent).toContain(moving);
  });
});

describe('Home: hover rules only where a pointer hovers', () => {
  it('the agenda link underlines on hover inside (hover: hover) and (pointer: fine) only', () => {
    const css = readFileSync(join(process.cwd(), 'src/clubhouse/styles/home.css'), 'utf8');
    expect(css).toMatch(/@media \(hover: hover\) and \(pointer: fine\) \{\s*\.ch-h-agenda__open:hover \{/);
    expect(css.replace(/@media \(hover: hover\) and \(pointer: fine\) \{\s*\.ch-h-agenda__open:hover \{[^}]*\}\s*\}/, '')).not.toMatch(/\.ch-h-agenda__open:hover/);
  });
});
