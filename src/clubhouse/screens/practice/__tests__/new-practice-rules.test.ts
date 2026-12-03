import { describe, expect, it } from 'vitest';
import { defaultStart, lengthGap, planTitle, repeatFor, weekdayOf, withLength } from '../new-practice';

/** RULES R3 to R5 (practice audit, 1 Dec 2026): where New plan starts, how long the practice runs, and what the plan is called. */
describe('R3: the start New plan opens on', () => {
  it('opens on Repeat when the team has a past plan, else CoachHelm, else a starter', () => {
    expect(defaultStart({ copies: 2, helper: true })).toBe('repeat');
    expect(defaultStart({ copies: 0, helper: true })).toBe('ask');
    expect(defaultStart({ copies: 0, helper: false })).toBe('starter');
  });

  it('repeats the most recent plan on the same weekday, else the most recent', () => {
    const copies = [
      { id: 'thu', label: 'Practice · Thu, Nov 26', weekday: 4 },
      { id: 'tue', label: 'Practice · Tue, Nov 24', weekday: 2 },
      { id: 'tue-old', label: 'Practice · Tue, Nov 17', weekday: 2 },
    ];
    expect(repeatFor(copies, 2)?.id).toBe('tue');
    expect(repeatFor(copies, 5)?.id).toBe('thu');
    expect(repeatFor(copies, null)?.id).toBe('thu');
    expect(repeatFor([], 2)).toBeNull();
    expect(weekdayOf('2026-12-01')).toBe(2);
  });
});

describe('R4: length follows the source', () => {
  const practice = { date: '2026-12-02', start: '15:00', end: '17:00', place: '' };
  it('a new practice ends at its start plus the source’s length, rounded to 5 minutes', () => {
    expect(withLength(practice, 315).end).toBe('20:15');
    expect(withLength(practice, 73).end).toBe('16:15');
    expect(withLength(practice, null)).toBe(practice);
    expect(withLength({ ...practice, start: '22:00' }, 180)).toEqual({ ...practice, start: '22:00' });
  });

  it('a practice already on the calendar says when the plan runs over, and to when it would extend', () => {
    expect(lengthGap(195, 120, { clock: '15:00' })).toEqual({ over: true, plan: 195, window: 120, extendTo: '18:15' });
    expect(lengthGap(90, 120, { clock: '15:00' })).toEqual({ over: false, plan: 90, window: 120, extendTo: null });
    expect(lengthGap(120, 120, { clock: '15:00' })).toBeNull();
    expect(lengthGap(195, null, { clock: '15:00' })).toBeNull();
    expect(lengthGap(600, 120, { clock: '20:00' })?.extendTo).toBeNull();
  });
});

describe('R5: the plan’s title', () => {
  it('is the source’s name', () => {
    expect(planTitle('repeat', { name: 'Tuesday ball-striking' })).toBe('Tuesday ball-striking');
    expect(planTitle('template', { name: 'Qualifier prep' })).toBe('Qualifier prep');
    expect(planTitle('starter', { name: 'Class-day 75' })).toBe('Class-day 75');
  });
  it('with CoachHelm or Blank is Practice and what it works on', () => {
    expect(planTitle('ask', { areas: ['Putting', 'Approach'] })).toBe('Practice · Putting, Approach');
    expect(planTitle('ask', { areas: [] })).toBe('Practice');
    expect(planTitle('blank', {})).toBe('Practice');
  });
});
