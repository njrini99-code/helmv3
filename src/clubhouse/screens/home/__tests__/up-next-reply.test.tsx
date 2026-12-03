import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { LazyMotion, domAnimation } from 'motion/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const haptic = vi.hoisted(() => vi.fn());
vi.mock('../../../lib/haptics', () => ({ haptic }));
vi.mock('../../../lib/track', () => ({ chReport: vi.fn(), chTrail: vi.fn(), chTagSession: vi.fn() }));
const refresh = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh, replace: vi.fn() }) }));
vi.mock('next/link', () => ({
  default: ({ children, href, ...rest }: { children: React.ReactNode; href: string }) => <a href={href} {...rest}>{children}</a>,
  useLinkStatus: () => ({ pending: false }),
}));
// The live write is the Hub's server action; the tests pass their own, so the action module never loads.
const respondToEvent = vi.hoisted(() => vi.fn());
vi.mock('@/app/golf/actions/calendar-events', () => ({ respondToEvent }));

import type { ChHomeEvent } from '../../../data/home';
import { ToastProvider } from '../../../ui/Toast';
import { UpNext } from '../UpNext';

/**
 * NA-7 (owner pick, 3 Dec 2026): the player replies to Up next from Home, on the Hub's write path. The answer shows at
 * once and goes back if the server refuses; a coach's card and a card already answered are the plain link they were.
 */
const ev = (over: Partial<ChHomeEvent> = {}): ChHomeEvent =>
  ({
    id: 'e1',
    title: 'Team dinner',
    type: 'meeting',
    date: '2026-12-05',
    startIso: '2026-12-05T23:00:00.000Z',
    endIso: null,
    allDay: false,
    startLabel: '6:00 PM',
    rangeLabel: '6:00 – 8:00 PM',
    location: 'Clubhouse',
    invitees: null,
    going: null,
    conflict: false,
    mine: 'needed',
    ...over,
  }) as ChHomeEvent;

const mount = (e: ChHomeEvent, reply?: (id: string, s: 'accepted' | 'tentative' | 'declined') => Promise<{ success: boolean; error?: string }>) =>
  render(
    <LazyMotion features={domAnimation}>
      <ToastProvider>
        <UpNext e={e} now={new Date('2026-12-04T12:00:00.000Z')} kicker="Up next" reply={reply} />
      </ToastProvider>
    </LazyMotion>,
  );
const checked = () => screen.getAllByRole('radio').filter((b) => b.getAttribute('aria-checked') === 'true').map((b) => b.textContent);

beforeEach(() => {
  haptic.mockClear();
  refresh.mockClear();
});
afterEach(cleanup);

describe('Up next reply (NA-7)', () => {
  it('a reply due: the card is a box whose title opens the event, with Going, Maybe and Can’t', () => {
    const { container } = mount(ev());
    const card = container.querySelector('.ch-hm-next')!;
    expect(card.tagName).toBe('DIV');
    expect(card.classList.contains('is-asking')).toBe(true);
    expect(screen.getByRole('link', { name: /Team dinner/ }).getAttribute('href')).toBeTruthy();
    expect(screen.getByRole('radiogroup', { name: 'Your reply for Team dinner' })).toBeTruthy();
    expect(screen.getAllByRole('radio').map((b) => b.textContent)).toEqual(['Going', 'Maybe', 'Can’t']);
    // No interactive element inside a link.
    expect(container.querySelector('a button, a [role="radio"]')).toBeNull();
  });

  it('an answer shows at once, on the Hub’s write, with a select tick; the page refreshes after', async () => {
    let settle!: (v: { success: boolean }) => void;
    const reply = vi.fn(() => new Promise<{ success: boolean }>((r) => (settle = r)));
    mount(ev(), reply);
    fireEvent.click(screen.getByRole('radio', { name: 'Going' }));
    expect(checked()).toEqual(['Going']);
    expect(haptic).toHaveBeenCalledWith('select');
    expect(reply).toHaveBeenCalledWith('e1', 'accepted');
    expect(refresh).not.toHaveBeenCalled();
    await act(async () => settle({ success: true }));
    expect(checked()).toEqual(['Going']);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('a refused reply goes back to what the server last took, and says so (CH-10001)', async () => {
    const reply = vi.fn(async () => ({ success: false, error: 'Replies are closed for this event' }));
    mount(ev(), reply);
    await act(async () => void fireEvent.click(screen.getByRole('radio', { name: 'Maybe' })));
    expect(checked()).toEqual([]);
    expect(refresh).not.toHaveBeenCalled();
    expect(document.body.textContent).toMatch(/Couldn’t send your reply for Team dinner/);
  });

  it('after an answer, a second one changes it and a refusal goes back to the first', async () => {
    const reply = vi.fn(async (_id: string, s: string) => (s === 'declined' ? { success: false } : { success: true }));
    mount(ev(), reply);
    await act(async () => void fireEvent.click(screen.getByRole('radio', { name: 'Going' })));
    await act(async () => void fireEvent.click(screen.getByRole('radio', { name: 'Can’t' })));
    expect(checked()).toEqual(['Going']);
  });

  it('already answered, a trip, or a coach’s card: the plain link card, no reply row', () => {
    for (const e of [ev({ mine: 'going' }), ev({ mine: null }), ev({ mine: undefined }), ev({ trip: { id: 't1', leaves: null, back: '2026-12-07' } })]) {
      const { container, unmount } = mount(e);
      expect(container.querySelector('.ch-hm-next')!.tagName).toBe('A');
      expect(screen.queryByRole('radiogroup')).toBeNull();
      unmount();
    }
  });
});

describe('the reply row’s material', () => {
  const css = readFileSync(join(process.cwd(), 'src/clubhouse/styles/home.css'), 'utf8');
  it('the title link covers the card and the row sits over it; keys are 44pt tall', () => {
    expect(css).toMatch(/\.ch-hm-next__open::before \{[^}]*position: absolute;[^}]*inset: 0;[^}]*z-index: 1;/);
    expect(css).toMatch(/\.ch-hm-reply__row \{[^}]*position: relative;[^}]*z-index: 2;/);
    expect(css).toMatch(/\.ch-hm-reply button \{[^}]*min-height: 44px;/);
  });
});
