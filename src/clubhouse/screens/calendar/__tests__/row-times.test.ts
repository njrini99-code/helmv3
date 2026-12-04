import { describe, expect, it } from 'vitest';
import { rowTimes, type ChCalEvent } from '../model';

/** CAL-10 (owner pick, 2026-12-03): a row's time column names what it holds, each line with its half. */
type Row = Pick<ChCalEvent, 'allDay' | 'start' | 'end' | 'date' | 'span'>;
const row = (over: Partial<Row> = {}): Row => ({ allDay: false, start: 6.5, end: 7.5, date: '2026-12-03', span: null, ...over });
// A bus from 10 PM on the 3rd to 2 AM on the 5th: one entry per day (60104).
const span = { from: '2026-12-03', to: '2026-12-05', start: 22, end: 2 } as ChCalEvent['span'];

describe('CAL-10: the Day row’s time column', () => {
  it('a plain event: the start, bare on the phone, over the end with its half', () => {
    expect(rowTimes(row(), false)).toEqual({ top: '6:30', end: '7:30 AM', through: false });
    expect(rowTimes(row({ start: 18.5, end: 19.5 }), false)).toEqual({ top: '6:30', end: '7:30 PM', through: false });
    // The List keeps both halves.
    expect(rowTimes(row(), true).top).toBe('6:30 AM');
  });

  it('an overnight run: first day ends “– 2:00 AM”, the last reads “Until” over “2:00 AM”, a middle day “All day”', () => {
    expect(rowTimes(row({ date: '2026-12-03', start: 22, end: 24, span }), false)).toEqual({ top: '10:00', end: '2:00 AM', through: true });
    expect(rowTimes(row({ date: '2026-12-04', start: 0, end: 24, span }), false)).toEqual({ top: 'All day', end: null, through: false });
    expect(rowTimes(row({ date: '2026-12-05', start: 0, end: 2, span }), false)).toEqual({ top: 'Until', end: '2:00 AM', through: false });
  });

  it('an end at midnight says its half; an all-day event says “All day”; the 24-hour clock writes its own way', () => {
    expect(rowTimes(row({ start: 22, end: 24 }), false).end).toBe('12:00 AM');
    expect(rowTimes(row({ allDay: true, start: null, end: null }), false)).toEqual({ top: 'All day', end: null, through: false });
    expect(rowTimes(row({ start: 18.5, end: 19.5 }), false, '24')).toEqual({ top: '18:30', end: '19:30', through: false });
  });
});
