import { LazyMotion, domMax } from 'motion/react';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const prefs = vi.hoisted(() => ({ showAnimations: true }));
vi.mock('../../../lib/haptics', () => ({ haptic: vi.fn() }));
vi.mock('../../../lib/track', () => ({ chReport: vi.fn(), chTrail: vi.fn(), chTagSession: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), prefetch: vi.fn(), refresh: vi.fn(), back: vi.fn() }), usePathname: () => '/golf/dashboard' }));
vi.mock('@/hooks/golf/use-appearance-preferences', () => ({ useAppearancePreferences: () => ({ showAnimations: prefs.showAnimations, updatePreferences: vi.fn() }) }));

import type { ChLatestRound } from '../../../data/home';
import { carriedFor, resetCarryForTests } from '../../../lib/carry';
import { captureShare, forgetShare } from '../../../lib/share-morph';
import { CoachLatest } from '../CoachLatest';
import { carriedLatestRound } from '../latest-carry';

/**
 * Home's latest-round card (P002), MO-13 and MO-15 (owner picks, 2026-12-03). Paging slides the round across in the
 * direction tapped (ui/Swap, slide), the card's frame staying put; "Open recap" takes the card's score with it into the
 * review's hero over the push (the card is its share scope), and leaves what the card shows for the review's skeleton so
 * that hero is there from the push's first frame. Motion only: the card reads as it did (Player Home is permanent).
 */
const round = (id: string, playerName: string, score: number, toPar: number, date: string): ChLatestRound => ({
  id,
  playerId: `p-${id}`,
  playerName,
  meta: `Pebble Creek · ${date}`,
  date,
  course: 'Pebble Creek',
  kind: 'tournament',
  score,
  toPar,
  holes: null,
  gir: '10/18',
  putts: 30,
  sg: 1.2,
});
const rounds = [round('11111111-1111-4111-8111-111111111111', 'Sofia Reyes', 70, -2, '2026-11-28'), round('22222222-2222-4222-8222-222222222222', 'Jonah Park', 74, 2, '2026-11-27')];

beforeEach(() => {
  prefs.showAnimations = true;
  resetCarryForTests();
  vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({ matches: query.includes('max-width: 820px'), media: query, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn() }) as unknown as MediaQueryList);
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({ left: 300, top: 400, width: 30, height: 22, right: 330, bottom: 422, x: 300, y: 400, toJSON: () => ({}) }) as DOMRect);
  HTMLElement.prototype.animate = vi.fn(() => ({ cancel: vi.fn(), finished: Promise.resolve(), play: vi.fn(), pause: vi.fn() }) as unknown as Animation) as unknown as HTMLElement['animate'];
});
afterEach(() => {
  forgetShare();
  cleanup();
  vi.restoreAllMocks();
});

function card() {
  return render(
    <LazyMotion features={domMax}>
      <div className="ch-root ch-hm ch-hm--coach" data-ui="clubhouse">
        <CoachLatest data={{ rounds, error: false, holesError: false }} covered={false} />
      </div>
    </LazyMotion>,
  );
}

describe('paging the latest round (MO-15)', () => {
  it('slides the round inside the card’s frame: the round’s parts sit in a swap keyed by the round, the frame outside it', () => {
    const { container } = card();
    const frame = container.querySelector('.ch-ph-card')!;
    expect(frame.firstElementChild?.classList.contains('ch-swap')).toBe(true);
    expect(frame.querySelector('.ch-swap .ch-ph-rd')).not.toBeNull();
    // HOME-8: the pager is the players' faces; picking the second slides its round in.
    const faces = within(screen.getByRole('group', { name: 'Choose a round' })).getAllByRole('button');
    fireEvent.click(faces[1]!);
    // The new round is the one on show; the faces change in place, outside the swap.
    expect(screen.getAllByText('Jonah Park').some((el) => !el.closest('[inert]'))).toBe(true);
    expect(faces[1]!.getAttribute('aria-pressed')).toBe('true');
    expect(faces[1]!.closest('.ch-swap')).toBeNull();
  });

  it('keeps the card’s layout: its parts stack on the card’s own gap, and the player card’s inset rules see through the swap', () => {
    const css = readFileSync(join(process.cwd(), 'src/clubhouse/styles/home.css'), 'utf8');
    expect(css).toMatch(/\.ch-ph-card > \.ch-swap > \.ch-swap__item > \.ch-swap__body \{\s*display: flex;\s*flex-direction: column;\s*gap: inherit;/);
    expect(css).toMatch(/\.ch-ph-card > :not\(\.ch-ph-nines, \.ch-swap\),\s*\.ch-hm--player\[data-ch-crh='on'\] \.ch-ph-card > \.ch-swap > \.ch-swap__item > \.ch-swap__body > :not\(\.ch-ph-nines\)/);
  });

  it('glides the sections under it when the new round is taller or shorter', () => {
    const src = readFileSync(join(process.cwd(), 'src/clubhouse/screens/home/CoachLatest.tsx'), 'utf8');
    const player = readFileSync(join(process.cwd(), 'src/clubhouse/screens/home/PlayerHomePhone.tsx'), 'utf8');
    for (const s of [src, player]) expect(s).toMatch(/<Swap swapKey=\{r\.id\} kind="slide" dir=\{dir\} glideAfter="\.ch-hm-sec">/);
  });
});

describe('Open recap carries the score into the review (MO-13)', () => {
  it('the card is the scope: Open recap, which holds no figure, takes the round’s score', () => {
    const { container } = card();
    expect(container.querySelector('.ch-ph-card')!.hasAttribute('data-ch-share-scope')).toBe(true);
    const recap = screen.getByRole('link', { name: /Open recap/ });
    captureShare(recap);
    const score = container.querySelector<HTMLElement>('[data-ch-share-from]')!;
    expect(score.getAttribute('data-ch-share')).toBe('round-score');
    expect(score.hasAttribute('data-ch-share-from')).toBe(true);
    expect(score.textContent).toBe('70');
  });

  it('leaves what the card shows for the review’s skeleton, in the review’s own kicker', async () => {
    card();
    const recap = screen.getByRole('link', { name: /Open recap/ });
    recap.addEventListener('click', (e) => e.preventDefault());
    await act(async () => {
      fireEvent.click(recap);
    });
    const carried = carriedFor(recap.getAttribute('href')!);
    expect(carried).toMatchObject({ kind: 'round', course: 'Pebble Creek', score: '70', toPar: '−2', under: true, nine: false });
    expect(carried!.kicker).toMatch(/^Sofia Reyes · \w{3} Nov 28 · Tournament$/);
  });

  it('carries nothing when the card doesn’t know the day or the course', () => {
    expect(carriedLatestRound({ ...rounds[0]!, date: undefined })).toBeNull();
    expect(carriedLatestRound({ ...rounds[0]!, course: null })).toBeNull();
  });
});
