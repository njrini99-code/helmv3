import { describe, expect, it } from 'vitest';
import { defaultPublishAt, publishAtInstant, publishAtLine, publishDays } from '../practice-schedule-time';

/** Scheduled publish (RULES F6): the coach's day and time are the team's wall clock, whatever the device's zone, across daylight saving. */
const LA = 'America/Los_Angeles';
const NY = 'America/New_York';

describe('publishAtInstant', () => {
  it('reads 8:00 PM in the team’s zone, not the device’s', () => {
    expect(publishAtInstant('2026-12-01', '20:00', LA)?.toISOString()).toBe('2026-12-02T04:00:00.000Z');
    expect(publishAtInstant('2026-12-01', '20:00', NY)?.toISOString()).toBe('2026-12-02T01:00:00.000Z');
  });
  it('follows daylight saving: the evening before the fall-back is PDT, the evening of it PST', () => {
    expect(publishAtInstant('2026-10-31', '20:00', LA)?.toISOString()).toBe('2026-11-01T03:00:00.000Z');
    expect(publishAtInstant('2026-11-01', '20:00', LA)?.toISOString()).toBe('2026-11-02T04:00:00.000Z');
  });
  it('follows the spring-forward: the evening after it is PDT', () => {
    expect(publishAtInstant('2026-03-07', '20:00', LA)?.toISOString()).toBe('2026-03-08T04:00:00.000Z');
    expect(publishAtInstant('2026-03-08', '20:00', LA)?.toISOString()).toBe('2026-03-09T03:00:00.000Z');
  });
  it('gives a time inside the spring-forward gap a real instant within the hour around it', () => {
    const at = publishAtInstant('2026-03-08', '02:30', LA)!;
    expect(at.getTime()).toBeGreaterThanOrEqual(Date.parse('2026-03-08T09:00:00Z'));
    expect(at.getTime()).toBeLessThanOrEqual(Date.parse('2026-03-08T11:00:00Z'));
  });
  it('refuses a malformed day or time', () => {
    expect(publishAtInstant('2026-12-1', '20:00', LA)).toBeNull();
    expect(publishAtInstant('2026-12-01', '8 PM', LA)).toBeNull();
    expect(publishAtInstant('2026-12-01', '24:00', LA)).toBeNull();
  });
});

describe('publishDays and the default', () => {
  it('names the practice’s own day in the team’s zone, and the calendar day before it', () => {
    // 6 PM on Tue 1 Dec in Los Angeles is already 2 Dec in UTC.
    expect(publishDays('2026-12-02T02:00:00Z', LA)).toEqual({ nightBefore: '2026-11-30', practiceDay: '2026-12-01' });
  });
  it('crosses a month and a year by the calendar', () => {
    expect(publishDays('2027-01-01T17:00:00Z', NY)).toEqual({ nightBefore: '2026-12-31', practiceDay: '2027-01-01' });
  });
  it('opens on 8:00 PM the night before', () => {
    expect(defaultPublishAt('2026-12-02T23:00:00Z', LA, null)).toEqual({ date: '2026-12-01', time: '20:00' });
  });
  it('opens on the schedule already set, as it reads in the zone', () => {
    expect(defaultPublishAt('2026-12-02T23:00:00Z', LA, '2026-12-02T15:30:00Z')).toEqual({ date: '2026-12-02', time: '07:30' });
  });
  it('the night-before default lands on 8 PM local across the fall-back', () => {
    const d = defaultPublishAt('2026-11-01T22:00:00Z', LA, null)!;
    expect(publishAtInstant(d.date, d.time, LA)?.toISOString()).toBe('2026-11-01T03:00:00.000Z');
  });
});

describe('publishAtLine', () => {
  it('says the weekday and the time in the team’s zone: "Tue 8:00 PM"', () => {
    expect(publishAtLine('2026-12-02T04:00:00Z', LA)).toBe('Tue 8:00 PM');
    expect(publishAtLine('2026-12-02T04:00:00Z', NY)).toBe('Tue 11:00 PM');
  });
});
