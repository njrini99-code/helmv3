import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { LazyMotion, domAnimation } from 'motion/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../lib/haptics', () => ({ haptic: vi.fn() }));
vi.mock('../../../lib/track', () => ({ chReport: vi.fn(), chTrail: vi.fn(), chTagSession: vi.fn() }));
const refresh = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh, replace: vi.fn() }) }));
vi.mock('next/link', () => ({
  default: ({ children, href, ...rest }: { children: React.ReactNode; href: string }) => <a href={href} {...rest}>{children}</a>,
  useLinkStatus: () => ({ pending: false }),
}));
// The live writes are Team Hub's server actions; the tests pass their own, so the action modules never load.
vi.mock('@/app/golf/actions/calendar-events', () => ({ respondToEvent: vi.fn() }));
vi.mock('@/app/golf/actions/communication', () => ({ acknowledgeAnnouncement: vi.fn() }));

import type { ChAskItem, ChPlayerAsks } from '../../../data/player-home';
import { ToastProvider } from '../../../ui/Toast';
import { CoachAsks, taskLine, type ChAskWrites } from '../CoachAsks';

/**
 * HOME-6 (owner pick A, 3 Dec 2026; narrowed the same day to "accept or acknowledge"): a player answers their coach's
 * asks on Home: an event's Accept (NA-7's key), a post's Got it, a task's Open. Up to three rows; an answered row leaves, and comes back if the server refuses; the
 * event Up next already asks about is not listed twice; more than three: See all in Team Hub. Nothing asked: no section.
 */
const event = (id: string, title = id): ChAskItem => ({ kind: 'event', id, title, when: 'Fri · 7:00 PM' });
const ack = (id: string, title = id): ChAskItem => ({ kind: 'ack', id, title, body: 'Bus leaves at 7' });
const task = (id: string, due = '2026-12-05'): ChAskItem => ({ kind: 'task', id, title: `Task ${id}`, due });
const asks = (items: ChAskItem[], counts: Partial<ChPlayerAsks> = {}): ChPlayerAsks => ({
  rsvps: items.filter((x) => x.kind === 'event').length,
  acks: items.filter((x) => x.kind === 'ack').length,
  tasksDue: items.filter((x) => x.kind === 'task').length,
  items,
  ...counts,
});
const mount = (a: ChPlayerAsks | null, props: { upNext?: string | null; writes?: ChAskWrites; error?: boolean } = {}) =>
  render(
    <LazyMotion features={domAnimation}>
      <ToastProvider>
        <CoachAsks asks={a} today="2026-12-03" {...props} />
      </ToastProvider>
    </LazyMotion>,
  );
// A leaving row stays mounted while it fades (ListPresence, data-leaving): the list is the rows that are not leaving.
const rows = (c: HTMLElement) => [...c.querySelectorAll('.ch-ph-ask:not([data-leaving]) b')].map((b) => b.textContent);

beforeEach(() => refresh.mockClear());
afterEach(cleanup);

describe('From your coach, answered on Home (HOME-6)', () => {
  it('lists up to three asks, each with its one action, and See all when there are more', () => {
    const { container } = mount(asks([event('Qualifier'), ack('Pairings'), task('t1'), task('t2')]));
    expect(rows(container)).toEqual(['Qualifier', 'Pairings', 'Task t1']);
    expect(screen.getByRole('button', { name: /^Accept\s*Qualifier$/ })).toBeTruthy();
    // Never Going, Maybe or Can't, and no reply wording (owner, 3 Dec 2026).
    expect(screen.queryByRole('radio')).toBeNull();
    expect(document.body.textContent).not.toMatch(/reply|RSVP/i);
    expect(screen.getByRole('button', { name: 'Got it' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open Task t1' }).getAttribute('href')).toContain('tab=tasks&task=t1');
    expect(screen.getByRole('link', { name: /See all in Team Hub/ })).toBeTruthy();
  });

  it('three or fewer: no See all; nothing asked: no section at all', () => {
    mount(asks([ack('Pairings')]));
    expect(screen.queryByRole('link', { name: /See all/ })).toBeNull();
    cleanup();
    const { container } = mount(asks([]));
    expect(container.querySelector('.ch-ph-asklist, .ch-ph-asks')).toBeNull();
  });

  it('a failed read keeps its notice (CH-2225)', () => {
    const { container } = mount(null, { error: true });
    expect(container.querySelector('[data-ch-code="CH-2225"], .ch-notice')).toBeTruthy();
  });

  it('the event Up next already asks about is not listed twice', () => {
    const { container } = mount(asks([event('dinner', 'Team dinner'), ack('Pairings')]), { upNext: 'dinner' });
    expect(rows(container)).toEqual(['Pairings']);
    expect(screen.queryByRole('button', { name: /^Accept/ })).toBeNull();
  });

  it('Got it hides the row at once on the acknowledge write, then reads the page again', async () => {
    let settle!: (v: { success: boolean }) => void;
    const acknowledge = vi.fn(() => new Promise<{ success: boolean }>((r) => (settle = r)));
    const { container } = mount(asks([ack('a1', 'Pairings'), task('t1')]), { writes: { acknowledge } });
    fireEvent.click(screen.getByRole('button', { name: 'Got it' }));
    expect(acknowledge).toHaveBeenCalledWith('a1');
    expect(rows(container)).not.toContain('Pairings');
    await act(async () => settle({ success: true }));
    expect(rows(container)).not.toContain('Pairings');
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('a refused acknowledgement brings the row back and says so (CH-10002)', async () => {
    const acknowledge = vi.fn(async () => ({ success: false, error: 'nope' }));
    const { container } = mount(asks([ack('a1', 'Pairings')]), { writes: { acknowledge } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Got it' })));
    expect(rows(container)).toContain('Pairings');
    expect(refresh).not.toHaveBeenCalled();
    expect(await screen.findByText(/Couldn’t acknowledge “Pairings”/)).toBeTruthy();
  });

  it('a write that throws brings the row back as well', async () => {
    const acknowledge = vi.fn(async () => {
      throw new Error('network');
    });
    const { container } = mount(asks([ack('a1', 'Pairings')]), { writes: { acknowledge } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Got it' })));
    expect(rows(container)).toContain('Pairings');
    expect(refresh).not.toHaveBeenCalled();
  });

  it('an event takes NA-7’s Accept on the Hub’s write: Accepted at once, and the page reads the answer back', async () => {
    let settle!: (v: { success: boolean }) => void;
    const write = vi.fn(() => new Promise<{ success: boolean }>((r) => (settle = r)));
    const { container } = mount(asks([event('q1', 'Qualifier'), ack('a1', 'Pairings')]), { writes: { accept: write } });
    fireEvent.click(screen.getByRole('button', { name: /^Accept\s*Qualifier$/ }));
    expect(write).toHaveBeenCalledWith('q1');
    expect(screen.getByRole('status').textContent).toBe('Accepted');
    await act(async () => settle({ success: true }));
    // The row keeps Accepted until the refreshed page no longer lists it.
    expect(rows(container)).toEqual(['Qualifier', 'Pairings']);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('a refused Accept goes back to Accept and says so (CH-10001)', async () => {
    const write = vi.fn(async () => ({ success: false, error: 'nope' }));
    mount(asks([event('q1', 'Qualifier')]), { writes: { accept: write } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: /^Accept\s*Qualifier$/ })));
    expect(screen.getByRole('button', { name: /^Accept\s*Qualifier$/ })).toBeTruthy();
    expect(await screen.findByText(/Couldn’t accept Qualifier/)).toBeTruthy();
  });

  it('a task reads due or overdue on the team’s date', () => {
    expect(taskLine('2026-12-05', '2026-12-03')).toBe('Task · due Sat, Dec 5');
    expect(taskLine('2026-12-01', '2026-12-03')).toBe('Task · overdue since Tue, Dec 1');
  });

  it('counts only (a fixture without items): the row of counts, as before', () => {
    const { container } = mount({ rsvps: 1, acks: 0, tasksDue: 2 });
    expect(container.querySelector('.ch-ph-asks')).toBeTruthy();
    expect(container.querySelector('.ch-ph-asklist')).toBeNull();
  });
});
