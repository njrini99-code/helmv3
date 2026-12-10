import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { LazyMotion, domAnimation } from 'motion/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../lib/haptics', () => ({ haptic: vi.fn() }));
vi.mock('../../../lib/track', () => ({ chReport: vi.fn(), chTrail: vi.fn(), chTagSession: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }), usePathname: () => '/golf/dashboard' }));
vi.mock('next/link', () => ({
  default: ({ children, href, prefetch: _p, ...rest }: { children: React.ReactNode; href: string; prefetch?: boolean }) => <a href={href} {...rest}>{children}</a>,
  useLinkStatus: () => ({ pending: false }),
}));

import type { ChLatestRound } from '../../../data/home';
import { ToastProvider } from '../../../ui/Toast';
import { CoachLatest } from '../CoachLatest';
import { CoachQueue, queueParts } from '../CoachQueue';
import { fullDay, moreThisWeek, roundSaid, toParWords } from '../latest-round-model';
import { accessibleName, expectLabelInName } from '../../../__tests__/label-in-name';

const round = (id: string, playerName: string, date: string, score: number, toPar: number | null): ChLatestRound => ({
  id,
  playerId: id,
  playerName,
  meta: `Oakmont CC · ${date}`,
  date,
  course: 'Oakmont CC',
  score,
  toPar,
  holes: null,
  gir: null,
  putts: null,
  sg: null,
});
const ROUNDS = [round('r1', 'Sofia Alvarez', '2026-12-01', 70, -2), round('r2', 'Theo Marchetti', '2026-11-30', 74, 2), round('r3', 'Jonah Okafor', '2026-11-24', 72, 0)];
const mount = (moreRounds: number | null) =>
  render(
    <LazyMotion features={domAnimation}>
      <ToastProvider>
        <CoachLatest data={{ rounds: ROUNDS, error: false } as never} covered={false} moreRounds={moreRounds} />
      </ToastProvider>
    </LazyMotion>,
  );
afterEach(cleanup);

describe('Latest rounds says whose rounds they are and that more exist (HOME-8)', () => {
  it('the pager is the players’ faces, 44pt each, the one showing pressed', () => {
    const { container } = mount(null);
    const group = screen.getByRole('group', { name: 'Choose a round' });
    const faces = within(group).getAllByRole('button');
    expect(faces.map((f) => accessibleName(f))).toEqual([
      'Sofia Alvarez, 70, Tuesday 1 December',
      'Theo Marchetti, 74, Monday 30 November',
      'Jonah Okafor, 72, Tuesday 24 November',
    ]);
    // WCAG 2.5.3 (axe label-content-name-mismatch, red in CI since 3 Dec): named by hidden text, not an aria-label the
    // coin's initials would have to sit in; the name opens with the player.
    faces.forEach((f, i) => expectLabelInName(f, ROUNDS[i]!.playerName));
    expect(faces.map((f) => f.getAttribute('aria-pressed'))).toEqual(['true', 'false', 'false']);
    fireEvent.click(faces[2]!);
    expect(container.querySelector('.ch-swap__body:not([inert]) .ch-ph-rd__b b')!.textContent).toBe('Jonah Okafor');
    expect(faces.map((f) => f.getAttribute('aria-pressed'))).toEqual(['false', 'false', 'true']);
    // The way the card moved, for a sliding pager (MO-15) to read.
    expect(container.querySelector('.ch-ph-card')!.getAttribute('data-ch-dir')).toBe('1');
    fireEvent.click(faces[0]!);
    expect(container.querySelector('.ch-ph-card')!.getAttribute('data-ch-dir')).toBe('-1');
  });

  it('the card ends with the week’s other rounds and Team stats; none more, no line', () => {
    mount(4);
    const also = document.querySelector('.ch-ph-card__also')!;
    expect(also.textContent).toMatch(/^4 more rounds this week/);
    expect(within(also as HTMLElement).getByRole('link', { name: 'Team stats' }).getAttribute('href')).toBe('/golf/dashboard/stats');
    cleanup();
    mount(null);
    expect(document.querySelector('.ch-ph-card__also')).toBeNull();
  });

  it('moreThisWeek takes the card’s own rounds in the week off This week’s count', () => {
    const week = { from: '2026-11-30', to: '2026-12-06' };
    expect(moreThisWeek(6, ROUNDS, week)).toBe(4);
    expect(moreThisWeek(2, ROUNDS, week)).toBeNull();
    expect(moreThisWeek(null, ROUNDS, week)).toBeNull();
    expect(moreThisWeek(6, ROUNDS, null)).toBeNull();
  });
});

describe('paging a round tells VoiceOver whose it is (HOME-9)', () => {
  it('one polite region: name, score, to par in words, course, the day in full, then the position', () => {
    expect(roundSaid(ROUNDS[0]!, 0, 3, true)).toBe('Sofia Alvarez, 70, 2 under par, Oakmont CC, Tuesday 1 December. Round 1 of 3.');
    // A player's own card leaves their name out.
    expect(roundSaid(ROUNDS[2]!, 2, 3, false)).toBe('72, even par, Oakmont CC, Tuesday 24 November. Round 3 of 3.');
    expect(toParWords(3)).toBe('3 over par');
    expect(fullDay('2026-10-12')).toBe('Monday 12 October');
  });

  it('the coach card says it on a page, and is silent on first paint', () => {
    const { container } = mount(null);
    // One region on the card (the toast host is the page's own).
    const live = container.querySelectorAll('[aria-live]:not(.ch-toasts)');
    expect(live).toHaveLength(1);
    expect(live[0]!.getAttribute('aria-live')).toBe('polite');
    expect(live[0]!.textContent).toBe('');
    fireEvent.click(screen.getAllByRole('button', { name: /^Theo Marchetti, / })[0]!);
    expect(live[0]!.textContent).toBe('Theo Marchetti, 74, 2 over par, Oakmont CC, Monday 30 November. Round 2 of 3.');
  });
});

describe('the capsule says how many events are not accepted, in words (HOME-10)', () => {
  const queue = (events: Array<{ id: string; date: string; missing: number; title?: string }>) => ({
    joinRequests: 0,
    replies: { missing: events.reduce((n, e) => n + e.missing, 0), events },
    overdueTasks: 0,
    unackedPosts: 0,
  });

  it('several events: the count of them, in the text and the link’s name', () => {
    const q = queue([
      { id: 'e1', date: '2026-12-04', missing: 3, title: 'Qualifier' },
      { id: 'e2', date: '2026-12-05', missing: 1, title: 'Practice' },
      { id: 'e3', date: '2026-12-06', missing: 1 },
    ]);
    expect(queueParts(q).parts[0]!.sub).toBe('3 events');
    render(<CoachQueue queue={q} phone />);
    const a = screen.getByRole('link', { name: '5 not accepted, 3 events' });
    // Two words on the phone's capsule (the second on its own line): run together, the drawn text was not in the name
    // (WCAG 2.5.3, axe label-content-name-mismatch, red in CI since 3 Dec).
    expect(a.textContent).toBe('5 not accepted 3 events');
    expectLabelInName(a);
    expect(a.getAttribute('title')).toBeNull();
  });

  it('one event: its name; on the desk line after a dot', () => {
    const q = queue([{ id: 'e1', date: '2026-12-04', missing: 2, title: 'Pinehurst qualifier' }]);
    render(<CoachQueue queue={q} />);
    const a = screen.getByRole('link', { name: '2 not accepted, Pinehurst qualifier' });
    expect(a.textContent).toBe('2 not accepted · Pinehurst qualifier');
  });
});
