import { describe, expect, it } from 'vitest';
import { addDays, expandBusyDates, spanDaysInWindow } from '../model';
import { windowFor } from '../../../data/calendar';

/**
 * A long event stays on the calendar for as long as it lasts (6 Dec 2026). The multi-day loops stopped 62 days after the
 * window's first day; the window became the month grid and 42 days either side (up to 126 days) on 5 Dec, so a block of
 * two or three months was drawn for its first 62 days in the window and then dropped, and the current month was empty.
 * A blocked-time row counted its 62 days from its own start and lost any block that began more than two months back.
 */
describe('days of a span inside the loaded window', () => {
  const win = { from: '2026-10-25', to: '2027-02-27' };

  it('holds every window day of a 100-day all-day block that began before the window', () => {
    const days = spanDaysInWindow('2026-09-01', '2026-12-09', win);
    expect(days[0]).toBe('2026-10-25');
    expect(days[days.length - 1]).toBe('2026-12-09');
    expect(days).toHaveLength(46);
  });

  it('holds a block that runs on past the window to the window’s last day', () => {
    const days = spanDaysInWindow('2026-12-01', '2027-06-30', win);
    expect(days[0]).toBe('2026-12-01');
    expect(days[days.length - 1]).toBe('2027-02-27');
    expect(days).toHaveLength(89);
  });

  it('holds all of a span longer than 62 days that sits inside the window', () => {
    expect(spanDaysInWindow('2026-11-01', '2027-01-31', win)).toHaveLength(92);
  });

  it('is empty for a span wholly before or after the window', () => {
    expect(spanDaysInWindow('2026-01-01', '2026-02-01', win)).toEqual([]);
    expect(spanDaysInWindow('2027-03-01', '2027-03-05', win)).toEqual([]);
  });

  it('draws every day of a block the window holds whatever the anchor', () => {
    for (let i = 0; i < 366; i += 7) {
      const anchor = addDays('2026-01-01', i);
      const w = windowFor(anchor);
      const days = spanDaysInWindow(addDays(anchor, -200), addDays(anchor, 200), w);
      expect(days[0]).toBe(w.from);
      expect(days[days.length - 1]).toBe(w.to);
    }
  });

  it('keeps a long blocked-time row on the days the window asks for, however far back it began', () => {
    const days = expandBusyDates({ start_date: '2026-06-01', end_date: '2026-12-31' }, null, '2026-11-25', '2026-12-10');
    expect(days).toHaveLength(16);
    expect(days[0]).toBe('2026-11-25');
  });
});
