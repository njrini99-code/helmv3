import { describe, expect, it } from 'vitest';
import { chTranslateY } from '../sheet-drag';

// PullToRefresh read `translate.split(' ')[1]`, which is undefined for `0px`: a browser serializes `translate: 0 0px`
// as `0px`, so a band caught at y = 0 (the first frame home from a full pull) came back NaN and snapped shut.
describe('chTranslateY', () => {
  it('reads the y of a two-value translate', () => {
    expect(chTranslateY('0px -42.5px')).toBe(-42.5);
    expect(chTranslateY('12px 30px 0px')).toBe(30);
  });
  it('reads a dropped zero y as 0, not NaN', () => {
    expect(chTranslateY('0px')).toBe(0);
    expect(chTranslateY('18px')).toBe(0);
  });
  it('reads none as no offset and an absent value as NaN', () => {
    expect(chTranslateY('none')).toBe(0);
    expect(chTranslateY('')).toBeNaN();
    expect(chTranslateY(undefined)).toBeNaN();
  });
});
