import { describe, expect, it } from 'vitest';
import type { PlanBlock } from '@/lib/coachhelm/v3/practice-plan/model';
import { blockDaySegs } from '../builder/builder-model';
import { dayStripLabel } from '../DayStrip';

/** Audit 1 Dec 2026 (finding 16): the day strip's spoken words counted each station of a rotation as a block. */
describe('the day strip in words', () => {
  const warm = { id: 'warm', kind: 'team', title: 'Warm-up', len: 30, coach: null, note: '', place: 'Range', drill: null } as PlanBlock;
  const rotation = {
    id: 'rot', kind: 'stations', title: 'Putting rotation', len: 60, coach: null, note: '', groupIds: [], grid: [],
    stations: ['a', 'b', 'c'].map((id) => ({ id, place: id, coach: null, drill: null, note: '' })),
  } as unknown as PlanBlock;

  it('counts a rotation as one block, however many stations it has', () => {
    const segs = [warm, rotation].flatMap((b) => blockDaySegs(b, () => 'skill'));
    expect(segs).toHaveLength(4);
    expect(dayStripLabel(segs)).toBe('2 blocks, 1 h 30');
  });

  it('says whole minutes when a rotation does not divide evenly', () => {
    const seven = { ...rotation, len: 50, stations: Array.from({ length: 7 }, (_, i) => ({ id: `s${i}`, place: '', coach: null, drill: null, note: '' })) } as unknown as PlanBlock;
    expect(dayStripLabel(blockDaySegs(seven, () => 'plain'))).toBe('1 block, 50 min');
  });
});
