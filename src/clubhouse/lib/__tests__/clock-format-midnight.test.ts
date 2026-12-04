import { describe, expect, it } from 'vitest';
import { clockAxisLabel, clockFromHour, clockFromMinutes, clockHourLabel, meridiemOfHour } from '../clock-format';

/**
 * Calendar tab scout (2026-12-03): an end at midnight (24:00, the calendar's end of a day) read "12:00 PM", noon. It is the
 * next day's 12 AM; noon is still 12 PM.
 */
describe('midnight at the end of a day', () => {
  it('reads 12:00 AM in 12 hours and 00:00 in 24', () => {
    expect(clockFromMinutes(24 * 60, '12')).toBe('12:00 AM');
    expect(clockFromHour(24, '12')).toBe('12:00 AM');
    expect(clockFromMinutes(24 * 60, '24')).toBe('00:00');
  });

  it('noon and the start of the day are unchanged', () => {
    expect(clockFromMinutes(12 * 60, '12')).toBe('12:00 PM');
    expect(clockFromMinutes(0, '12')).toBe('12:00 AM');
    expect(clockFromMinutes(23 * 60 + 45, '12')).toBe('11:45 PM');
  });

  it('the half beside a bare time, a grid edge and an axis label agree', () => {
    expect(meridiemOfHour(24, '12')).toBe(' AM');
    expect(meridiemOfHour(12, '12')).toBe(' PM');
    expect(clockHourLabel(24, '12')).toBe('12 AM');
    expect(clockHourLabel(12, '12')).toBe('12 PM');
    expect(clockAxisLabel(24, '12')).toBe('12a');
  });
});
