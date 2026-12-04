import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const refresh = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh, replace: vi.fn() }) }));

import type { ChHomeEvent } from '../../../data/home';
import { eventEnd, liveNext } from '../event-links';
import { resetHomeRefreshGuard, useHomeNextEnded } from '../use-day-rollover';

/**
 * HOME-3 (owner pick A, 3 Dec 2026): when the event in Up next ends on a page left open, the card moves on to the next
 * timed event today from the list the page holds; with none left today, the page asks the server once.
 */
const ev = (id: string, start: string, end: string | null, over: Partial<ChHomeEvent> = {}): ChHomeEvent => ({
  id,
  title: id,
  type: 'practice',
  date: '2026-12-03',
  timezone: 'America/New_York',
  startIso: start,
  endIso: end,
  allDay: false,
  startLabel: '',
  rangeLabel: '',
  location: null,
  invitees: null,
  going: null,
  conflict: false,
  ...over,
});
// Practice 3:30–5:00 PM, a meeting 6:00–6:45 PM, New York (UTC-5).
const practice = ev('practice', '2026-12-03T20:30:00.000Z', '2026-12-03T22:00:00.000Z');
const meeting = ev('meeting', '2026-12-03T23:00:00.000Z', '2026-12-03T23:45:00.000Z', { type: 'meeting' });
const allDay = ev('allday', '2026-12-03T05:00:00.000Z', null, { allDay: true });
const at = (iso: string) => new Date(iso);

describe('Up next moves on when its event ends (HOME-3)', () => {
  it('before the end, the server’s choice stands', () => {
    expect(liveNext(practice, [practice, meeting], at('2026-12-03T21:59:00.000Z'))).toEqual({ e: practice, ask: false });
  });

  it('at the end, the next timed event today takes the card', () => {
    expect(liveNext(practice, [allDay, practice, meeting], at('2026-12-03T22:12:00.000Z'))).toEqual({ e: meeting, ask: false });
  });

  it('with nothing timed left today, the card keeps the ended event and the page asks once', () => {
    expect(liveNext(meeting, [allDay, practice, meeting], at('2026-12-03T23:50:00.000Z'))).toEqual({ e: meeting, ask: true });
  });

  it('an all-day event, a trip and an unknown clock keep their own rules', () => {
    expect(liveNext(allDay, [allDay], at('2026-12-03T23:50:00.000Z'))).toEqual({ e: allDay, ask: false });
    const trip = ev('trip', '2026-12-03T05:00:00.000Z', null, { trip: { id: 't', leaves: null, back: '2026-12-05' } });
    expect(liveNext(trip, [], at('2026-12-03T23:50:00.000Z'))).toEqual({ e: trip, ask: false });
    expect(liveNext(practice, [practice, meeting], null)).toEqual({ e: practice, ask: false });
  });

  it('one rule for "over" with Today: no end saved runs an hour, as Calendar draws it', () => {
    const open = ev('open', '2026-12-03T20:30:00.000Z', null);
    expect(eventEnd(open)).toBe(Date.parse('2026-12-03T21:30:00.000Z'));
    expect(liveNext(open, [open, meeting], at('2026-12-03T21:00:00.000Z')).e).toBe(open);
    expect(liveNext(open, [open, meeting], at('2026-12-03T21:31:00.000Z')).e).toBe(meeting);
  });
});

describe('the ask when nothing is left today', () => {
  beforeEach(() => {
    refresh.mockClear();
    resetHomeRefreshGuard();
  });
  afterEach(cleanup);

  it('asks once per ended event, never for a frozen clock', () => {
    const { rerender } = renderHook(({ id, frozen }) => useHomeNextEnded(id, frozen), { initialProps: { id: null as string | null, frozen: false } });
    expect(refresh).not.toHaveBeenCalled();
    rerender({ id: 'meeting', frozen: false });
    expect(refresh).toHaveBeenCalledTimes(1);
    rerender({ id: 'meeting', frozen: false });
    expect(refresh).toHaveBeenCalledTimes(1);
    act(() => resetHomeRefreshGuard());
    rerender({ id: 'dinner', frozen: false });
    expect(refresh).toHaveBeenCalledTimes(2);
    refresh.mockClear();
    renderHook(() => useHomeNextEnded('other', true));
    expect(refresh).not.toHaveBeenCalled();
  });
});
