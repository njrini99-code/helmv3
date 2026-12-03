import { describe, expect, it } from 'vitest';
import { clockBare, clockRange } from '../practice-home-time';

const NY = 'America/New_York';
// 1 Dec 2026 is EST (UTC−5).
const at = (hhmm: string, day = '2026-12-01') => new Date(`${day}T${hhmm}:00-05:00`);

describe('Practice clock words (audit 1 Dec 2026: a range across noon or midnight dropped the start’s AM or PM)', () => {
  it('says AM or PM once when both ends share it', () => {
    expect(clockRange(at('15:00'), at('17:00'), NY)).toBe('3:00 to 5:00 PM');
    expect(clockRange(at('06:30'), at('08:00'), NY)).toBe('6:30 to 8:00 AM');
  });

  it('keeps the start’s when the range crosses noon', () => {
    expect(clockRange(at('11:00'), at('13:00'), NY)).toBe('11:00 AM to 1:00 PM');
  });

  it('keeps the start’s when the range crosses midnight', () => {
    expect(clockRange(at('23:00'), at('01:00', '2026-12-02'), NY)).toBe('11:00 PM to 1:00 AM');
  });

  it('is the start alone with no end, and reads the team’s zone', () => {
    expect(clockRange(at('15:00'), null, NY)).toBe('3:00 PM');
    expect(clockRange(at('15:00'), at('17:00'), 'America/Los_Angeles')).toBe('12:00 to 2:00 PM');
    expect(clockBare(at('15:05'), NY)).toBe('3:05');
  });
});
