import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { LazyMotion, domAnimation } from 'motion/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../lib/haptics', () => ({ haptic: vi.fn() }));
vi.mock('../../../lib/track', () => ({ chReport: vi.fn(), chTrail: vi.fn(), chTagSession: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }), usePathname: () => '/golf/dashboard' }));
vi.mock('next/link', () => ({
  default: ({ children, href, ...rest }: { children: React.ReactNode; href: string }) => <a href={href} {...rest}>{children}</a>,
  useLinkStatus: () => ({ pending: false }),
}));

import type { ChHomeEvent } from '../../../data/home';
import { ToastProvider } from '../../../ui/Toast';
import { Brief } from '../Brief';
import { briefText, homeBrief, homeSubline, type ChBriefPart, type ChSublineRow } from '../model';
import { nextReplies } from '../Week';

/**
 * HOME-7 (owner pick B, 3 Dec 2026): the players the brief names open the player peek from the sentence.
 * HOME-12 (owner pick A): two players who share a first name are told apart ("Sam M.", "Sam L.") in the brief, the Next
 * row and the Nudge, by chipNames (lib/names.ts).
 */
const quiet = (name: string, playerId: string, days = 12): ChSublineRow => ({ name, playerId, status: 'steady', quietDays: days });
const on = (name: string, playerId: string): ChSublineRow => ({ name, playerId, status: 'improving', quietDays: 2 });
const opts = { roundsError: false, nextCompetition: null };
const names = (parts: ChBriefPart[] | null) => (parts ?? []).filter((p) => typeof p !== 'string');

// jsdom has no modal dialog: open and close set the attribute, as the browser does.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.setAttribute('open', '');
};
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.removeAttribute('open');
};
afterEach(cleanup);

describe('the brief’s names (HOME-7, HOME-12)', () => {
  it('each player named is a part with their id; the words are the same sentence as before', () => {
    const rows = [quiet('Eli Brooks', 'p1'), on('Theo Marchetti', 'p2')];
    const parts = homeBrief(rows, opts);
    expect(names(parts)).toEqual([{ playerId: 'p1', label: 'Eli', name: 'Eli Brooks' }]);
    expect(briefText(parts!)).toBe(homeSubline(rows, opts));
  });

  it('two Sams are told apart by last initial, anywhere on the roster', () => {
    const rows = [quiet('Sam Moore', 'p1'), on('Sam Lee', 'p2')];
    expect(names(homeBrief(rows, opts)).map((n) => (n as { label: string }).label)).toEqual(['Sam M.']);
    // A clash with a player the brief does not name still tells them apart (the roster decides).
    expect(names(homeBrief([quiet('Sam Moore', 'p1')], { ...opts, roster: ['Sam Moore', 'Sam Lee'] })).map((n) => (n as { label: string }).label)).toEqual(['Sam M.']);
    expect(names(homeBrief([quiet('Sam Moore', 'p1')], { ...opts, roster: ['Sam Moore'] })).map((n) => (n as { label: string }).label)).toEqual(['Sam']);
  });

  it('the Next row and its Nudge say the label the loader gave', () => {
    const e = {
      id: 'q1',
      title: 'Qualifier',
      date: '2026-12-04',
      replyOpen: true,
      awaiting: [{ id: 'p1', name: 'Sam Moore', label: 'Sam M.' }],
    } as ChHomeEvent;
    const r = nextReplies(e, '2026-12-03')!;
    expect(r.nudge?.label).toBe('Nudge Sam M.');
    expect(r.nudge?.aria).toBe('Nudge Sam M. about Qualifier');
  });

  it('a named player is a button in the sentence that opens their peek, with Message, Player stats and CoachHelm', () => {
    const parts = homeBrief([quiet('Eli Brooks', 'p1')], opts)!;
    const data = { leaderboard: { rows: [], error: false }, latestRounds: { rounds: [], error: false } } as never;
    render(
      <LazyMotion features={domAnimation}>
        <ToastProvider>
          <Brief text={briefText(parts)} parts={parts} data={data} className="ch-hm-hero__brief" />
        </ToastProvider>
      </LazyMotion>,
    );
    const who = screen.getByRole('button', { name: 'Eli' });
    expect(who.closest('p')!.textContent).toBe(briefText(parts));
    expect(who.getAttribute('aria-haspopup')).toBe('dialog');
    fireEvent.click(who);
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain('Eli Brooks');
    expect(screen.getByRole('link', { name: /Message/ }).getAttribute('href')).toContain('player=p1');
    expect(screen.getByRole('link', { name: /Player stats/ }).getAttribute('href')).toContain('player=p1');
    expect(screen.getByRole('link', { name: /CoachHelm/ })).toBeTruthy();
  });

  it('without parts (fixtures) the brief is plain words', () => {
    const { container } = render(<Brief text="Everyone is on track." data={{} as never} className="x" />);
    expect(container.querySelector('button')).toBeNull();
    expect(container.textContent).toBe('Everyone is on track.');
  });
});
