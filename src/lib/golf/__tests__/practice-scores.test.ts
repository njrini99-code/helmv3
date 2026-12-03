import { describe, expect, it } from 'vitest';
import { checkScore, checkScoreFormat, clampScore, formatWords, parseScoreFormat, scoreErrorOf, scoreText, toStoredFormat } from '../practice-scores';

/** Practice F5: the score format's shape and the score maths, per format. The database's check is the same shape (20261201140000). */
describe('parseScoreFormat', () => {
  it('reads makes out of N and points, with a best note', () => {
    expect(parseScoreFormat({ type: 'makes', attempts: 10, best: ' Team best 9 of 10 ' })).toEqual({ type: 'makes', attempts: 10, best: 'Team best 9 of 10' });
    expect(parseScoreFormat({ type: 'points' })).toEqual({ type: 'points' });
  });
  it('reads anything else as unscored', () => {
    for (const bad of [null, undefined, 'makes', [], {}, { type: 'time' }, { type: 'proximity' }, { type: 'makes' }, { type: 'makes', attempts: 0 }, { type: 'makes', attempts: 101 }, { type: 'makes', attempts: 2.5 }, { type: 'makes', attempts: '10' }])
      expect(parseScoreFormat(bad)).toBeNull();
  });
  it('drops a blank best note', () => {
    expect(parseScoreFormat({ type: 'points', best: '   ' })).toEqual({ type: 'points' });
    expect(toStoredFormat({ type: 'makes', attempts: 5, best: '  ' })).toEqual({ type: 'makes', attempts: 5 });
  });
});

describe('checkScoreFormat', () => {
  it('holds attempts to 1 to 100 and the note to 60 characters', () => {
    expect(checkScoreFormat({ type: 'makes', attempts: 10 })).toBeNull();
    expect(checkScoreFormat({ type: 'makes', attempts: 0 })).toBe('Attempts are 1 to 100.');
    expect(checkScoreFormat({ type: 'makes', attempts: Number.NaN })).toBe('Attempts are 1 to 100.');
    expect(checkScoreFormat({ type: 'points', best: 'x'.repeat(61) })).toBe('Keep the best note to 60 characters.');
  });
});

describe('checkScore, per format', () => {
  it('makes: a whole number from 0 to the attempts', () => {
    const f = { type: 'makes', attempts: 10 } as const;
    expect(checkScore(f, 0)).toBeNull();
    expect(checkScore(f, 10)).toBeNull();
    expect(checkScore(f, 11)).toBe('Makes are 0 to 10.');
    expect(checkScore(f, -1)).toBe('Makes are 0 to 10.');
    expect(checkScore(f, 7.5)).toBe('Enter a whole number.');
  });
  it('points: a whole number, negatives allowed (a 3-putt can cost a point), within 1000 either way', () => {
    const f = { type: 'points' } as const;
    expect(checkScore(f, -3)).toBeNull();
    expect(checkScore(f, 1000)).toBeNull();
    expect(checkScore(f, 1001)).toBe('Points are -1000 to 1000.');
  });
  it('the − and + keys stay inside the range', () => {
    expect(clampScore({ type: 'makes', attempts: 10 }, 11)).toBe(10);
    expect(clampScore({ type: 'makes', attempts: 10 }, -1)).toBe(0);
    expect(clampScore({ type: 'points' }, -2)).toBe(-2);
    expect(clampScore({ type: 'points' }, 5000)).toBe(1000);
  });
});

describe('words', () => {
  it('says a format and a result plainly', () => {
    expect(formatWords({ type: 'makes', attempts: 10 })).toBe('Makes out of 10');
    expect(formatWords({ type: 'points' })).toBe('Points');
    expect(scoreText({ format: 'makes', value: 7, attempts: 10 })).toBe('7/10');
    expect(scoreText({ format: 'points', value: 18, attempts: null })).toBe('18 pts');
    expect(scoreText({ format: 'points', value: 1, attempts: null })).toBe('1 pt');
    expect(scoreText({ format: 'points', value: -1, attempts: null })).toBe('-1 pt');
  });
  it('turns each database refusal into its own words', () => {
    expect(scoreErrorOf('practice_score_value')).toBe('That score is outside the drill’s range.');
    expect(scoreErrorOf('practice_score_coach_entered')).toBe('Your coach already entered this score.');
    expect(scoreErrorOf('practice_score_player_not_on_team')).toBe('That player isn’t on the team.');
    expect(scoreErrorOf('practice_score_forbidden')).toBe('You can only enter your own score.');
    expect(scoreErrorOf('practice_score_unavailable')).toBe('This drill can’t take a score now.');
    expect(scoreErrorOf('connection reset')).toBe('Couldn’t save the score.');
  });
});
