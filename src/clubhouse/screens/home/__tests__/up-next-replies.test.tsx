import { cleanup, render, screen } from '@testing-library/react';
import { LazyMotion, domAnimation } from 'motion/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../lib/haptics', () => ({ haptic: vi.fn() }));
vi.mock('../../../lib/track', () => ({ chReport: vi.fn(), chTrail: vi.fn(), chTagSession: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }) }));
vi.mock('next/link', () => ({
  default: ({ children, href, ...rest }: { children: React.ReactNode; href: string }) => <a href={href} {...rest}>{children}</a>,
  useLinkStatus: () => ({ pending: false }),
}));
vi.mock('@/app/golf/actions/calendar-events', () => ({ respondToEvent: vi.fn() }));

import type { ChHomeEvent } from '../../../data/home';
import { ToastProvider } from '../../../ui/Toast';
import { UpNext } from '../UpNext';
import { upNextTally } from '../UpNextReplies';

/**
 * HOME-2 (owner pick B, 3 Dec 2026): the coach's Up next says where the replies stand (going, can't, no reply) and
 * Nudges the ones who haven't replied, only while the event takes a reply and someone hasn't. The Nudge opens Messages
 * prefilled (never sends) and is never inside the card's link.
 */
const ev = (over: Partial<ChHomeEvent> = {}): ChHomeEvent => ({
  id: 'q1',
  title: 'Pinehurst qualifier',
  type: 'qualifier',
  date: '2026-12-04',
  timezone: 'America/New_York',
  startIso: '2026-12-04T13:42:00.000Z',
  endIso: '2026-12-04T19:00:00.000Z',
  allDay: false,
  startLabel: '8:42 AM',
  rangeLabel: '8:42 AM – 2:00 PM',
  location: 'Pinehurst No. 2',
  invitees: ['Sofia Alvarez', 'Jonah Okafor', 'Theo Marchetti', 'Eli Brooks', 'Sam Moore', 'Sam Lee'],
  going: 3,
  declined: 0,
  maybe: 0,
  awaiting: [
    { id: 'p4', name: 'Eli Brooks', label: 'Eli' },
    { id: 'p5', name: 'Sam Moore', label: 'Sam M.' },
    { id: 'p6', name: 'Sam Lee', label: 'Sam L.' },
  ],
  replyOpen: true,
  conflict: false,
  ...over,
});
const today = '2026-12-03';
const mount = (e: ChHomeEvent) =>
  render(
    <LazyMotion features={domAnimation}>
      <ToastProvider>
        <UpNext e={e} now={new Date('2026-12-03T22:00:00.000Z')} kicker="Up next" tally={upNextTally(e, today)} />
      </ToastProvider>
    </LazyMotion>,
  );
afterEach(cleanup);

describe('Up next’s replies on the coach’s card (HOME-2)', () => {
  it('only while the event takes a reply, someone hasn’t answered, and the counts are known', () => {
    expect(upNextTally(ev(), today)).toMatchObject({ going: 3, declined: 0, maybe: 0, awaiting: 3 });
    expect(upNextTally(ev({ replyOpen: false }), today)).toBeNull();
    expect(upNextTally(ev({ awaiting: [] }), today)).toBeNull();
    expect(upNextTally(ev({ declined: null }), today)).toBeNull();
    expect(upNextTally(ev({ going: null }), today)).toBeNull();
  });

  it('draws the bar and its counts in words, and a Nudge that opens Messages prefilled', () => {
    const { container } = mount(ev({ going: 2, declined: 1 }));
    expect(container.querySelector('.ch-hm-next__counts')!.textContent).toBe('2 going1 can’t3 haven’t replied');
    // The bar draws only the parts above zero, each as wide as its count.
    const segs = [...container.querySelectorAll('.ch-hm-next__bar > i')].map((i) => [i.className, (i as HTMLElement).style.flexGrow]);
    expect(segs).toEqual([['is-going', '2'], ['is-declined', '1'], ['is-awaiting', '3']]);
    const nudge = screen.getByRole('link', { name: 'Nudge 3 players about Pinehurst qualifier' });
    expect(nudge.textContent).toBe('Nudge 3');
    expect(nudge.getAttribute('href')).toContain('/golf/dashboard/messages');
  });

  it('a maybe is a part of its own only when someone said it', () => {
    const { container } = mount(ev({ going: 2, maybe: 1 }));
    expect(container.querySelector('.ch-hm-next__counts')!.textContent).toBe('2 going1 maybe0 can’t3 haven’t replied');
  });

  it('the card is the box with a stretched title link, and the Nudge is never inside a link', () => {
    const { container } = mount(ev());
    const card = container.querySelector('.ch-hm-next')!;
    expect(card.tagName).toBe('DIV');
    expect(container.querySelector('h2 > a.ch-hm-next__open')!.textContent).toContain('Pinehurst qualifier');
    expect(container.querySelector('a a')).toBeNull();
    // A coach's card carries no player reply row.
    expect(screen.queryByRole('radiogroup')).toBeNull();
  });

  it('one player waiting: the Nudge names them, two Sams told apart (HOME-12)', () => {
    mount(ev({ awaiting: [{ id: 'p5', name: 'Sam Moore', label: 'Sam M.' }], going: 5 }));
    expect(screen.getByRole('link', { name: 'Nudge Sam M. about Pinehurst qualifier' }).textContent).toBe('Nudge Sam M.');
  });

  it('with no tally the card is the plain link it was (a player’s card, an event with no reply asked)', () => {
    const { container } = render(
      <LazyMotion features={domAnimation}>
        <ToastProvider>
          <UpNext e={ev({ replyOpen: false })} now={new Date('2026-12-03T22:00:00.000Z')} kicker="Up next" tally={null} />
        </ToastProvider>
      </LazyMotion>,
    );
    expect(container.querySelector('.ch-hm-next')!.tagName).toBe('A');
    expect(container.querySelector('.ch-hm-next__tally')).toBeNull();
  });
});
