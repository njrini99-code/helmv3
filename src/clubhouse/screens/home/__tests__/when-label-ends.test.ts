import { describe, expect, it } from 'vitest';
import type { ChHomeEvent } from '../../../data/home';
import { hoursMinutes, whenLabel } from '../event-links';

/**
 * Tab scout, Home (2026-12-03): the Up next when-label on a page left open. An event that has ended read "In 1 min", one
 * with no end time never read "Happening now", and a countdown on the hour read "In 2 h 0 min".
 */
const ev = (over: Partial<ChHomeEvent> = {}): ChHomeEvent => ({
  id: 'e1',
  title: 'Practice',
  type: 'practice',
  date: '2026-12-03',
  timezone: 'America/New_York',
  // 3:30 PM in New York.
  startIso: '2026-12-03T20:30:00.000Z',
  endIso: '2026-12-03T22:00:00.000Z',
  allDay: false,
  startLabel: '3:30 PM',
  rangeLabel: '3:30 – 5:00 PM',
  location: null,
  invitees: null,
  going: null,
  conflict: false,
  ...over,
});
const at = (iso: string) => new Date(iso);

describe('Home’s when-label at and after the start', () => {
  it('reads Happening now from the start to the end', () => {
    expect(whenLabel(ev(), at('2026-12-03T20:30:00.000Z'))).toEqual({ text: 'Happening now', soon: true });
    expect(whenLabel(ev(), at('2026-12-03T21:59:00.000Z'))).toEqual({ text: 'Happening now', soon: true });
  });

  it('an event that has ended reads as when it was today, never a countdown', () => {
    expect(whenLabel(ev(), at('2026-12-03T22:00:00.000Z'))).toEqual({ text: 'Today · 3:30 PM', soon: false });
    expect(whenLabel(ev(), at('2026-12-03T23:30:00.000Z')).text).not.toMatch(/^In /);
  });

  it('with no end time it is Happening now for an hour, as Calendar draws it, then reads as when it was', () => {
    const open = ev({ endIso: null });
    expect(whenLabel(open, at('2026-12-03T20:31:00.000Z'))).toEqual({ text: 'Happening now', soon: true });
    expect(whenLabel(open, at('2026-12-03T21:29:00.000Z'))).toEqual({ text: 'Happening now', soon: true });
    expect(whenLabel(open, at('2026-12-03T21:31:00.000Z'))).toEqual({ text: 'Today · 3:30 PM', soon: false });
  });
});

describe('Home’s countdown on the hour', () => {
  it('drops "0 min": "In 2 h", and keeps the minutes otherwise', () => {
    expect(whenLabel(ev(), at('2026-12-03T18:30:00.000Z')).text).toBe('In 2 h');
    expect(whenLabel(ev(), at('2026-12-03T18:20:00.000Z')).text).toBe('In 2 h 10 min');
    expect(whenLabel(ev(), at('2026-12-03T20:00:00.000Z'))).toEqual({ text: 'In 30 min', soon: true });
  });

  it('a trip’s departure countdown does the same', () => {
    const trip = ev({ type: 'travel', allDay: true, startLabel: 'All day', trip: { id: 't1', leaves: '2026-12-03T20:30:00.000Z', back: '2026-12-04' } });
    expect(whenLabel(trip, at('2026-12-03T17:30:00.000Z')).text).toBe('Leaves in 3 h');
  });

  it('hoursMinutes', () => {
    expect(hoursMinutes(60)).toBe('1 h');
    expect(hoursMinutes(125)).toBe('2 h 5 min');
  });
});
