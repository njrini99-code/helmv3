import { describe, expect, it } from 'vitest';
import { addDayString, copyKey, copySkipReason, shiftZoned, zoneOffsetAt, type CopySourceRow } from '../copy-week';

const NY = 'America/New_York';
const row = (over: Partial<CopySourceRow> = {}): CopySourceRow => ({
  event_type: 'practice',
  status: 'confirmed',
  recurrence_rule: null,
  parent_event_id: null,
  description: null,
  start_time: '2026-10-27T19:30:00Z',
  all_day: false,
  ...over,
});

describe('CAL-3 copy a week (server rules, 60809)', () => {
  it('a copy keeps its wall-clock time across the end of daylight time (1 Nov 2026)', () => {
    // Tue 27 Oct, 3:30 PM EDT is 19:30Z; a week on, Tue 3 Nov, 3:30 PM EST is 20:30Z.
    const s = shiftZoned('2026-10-27T19:30:00Z', 7, NY)!;
    expect(s).toEqual({ date: '2026-11-03', time: '15:30', offset: 300, iso: '2026-11-03T20:30:00.000Z' });
    expect(zoneOffsetAt(Date.parse('2026-10-27T19:30:00Z'), NY)).toBe(240);
    // And into daylight time in March.
    expect(shiftZoned('2027-03-09T15:00:00Z', 7, NY)!.iso).toBe('2027-03-16T14:00:00.000Z');
    expect(addDayString('2026-12-28', 7)).toBe('2027-01-04');
  });

  it('copies only plain events of the week named: never a round, trip, class, busy time, cancelled event or series day', () => {
    const week = '2026-10-25';
    expect(copySkipReason(row(), week, NY)).toBeNull();
    expect(copySkipReason(row({ event_type: 'meeting' }), week, NY)).toBeNull();
    expect(copySkipReason(row({ event_type: 'tournament' }), week, NY)).toBe('not-copyable');
    expect(copySkipReason(row({ event_type: 'qualifier' }), week, NY)).toBe('not-copyable');
    expect(copySkipReason(row({ event_type: 'travel' }), week, NY)).toBe('not-copyable');
    expect(copySkipReason(row({ event_type: 'class' }), week, NY)).toBe('not-copyable');
    expect(copySkipReason(row({ status: 'cancelled' }), week, NY)).toBe('cancelled');
    expect(copySkipReason(row({ recurrence_rule: 'FREQ=WEEKLY' }), week, NY)).toBe('series');
    expect(copySkipReason(row({ parent_event_id: 'p' }), week, NY)).toBe('series');
    expect(copySkipReason(row({ start_time: '2026-11-01T15:00:00Z' }), week, NY)).toBe('outside-week');
    // Sat 31 Oct, 9 PM EDT is 1 Nov in UTC but still the source week on the team's clock.
    expect(copySkipReason(row({ start_time: '2026-11-01T01:00:00Z' }), week, NY)).toBeNull();
    // An all-day row's day is its stored UTC date.
    expect(copySkipReason(row({ all_day: true, start_time: '2026-10-31T00:00:00+00:00' }), week, NY)).toBeNull();
  });

  it('the copy key is a stable v5-layout UUID per team, source and day', () => {
    const k = copyKey('team-1', 'event-1', '2026-11-03');
    expect(k).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(copyKey('team-1', 'event-1', '2026-11-03')).toBe(k);
    expect(copyKey('team-1', 'event-1', '2026-11-10')).not.toBe(k);
    expect(copyKey('team-2', 'event-1', '2026-11-03')).not.toBe(k);
  });
});
