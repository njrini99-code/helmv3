import { describe, expect, it } from 'vitest';
import type { PlanBodyV2 } from '@/lib/coachhelm/v3/practice-plan/model';
import { runRows, teamStops } from '../PlanRun';
import { publishHeldLine } from '../builder/Builder';

/** Run and Publish from the Practice audit of 1 Dec 2026: a plan with no groups shows the whole team's timeline, and Publish says why it waits. */
const body = (groups: PlanBodyV2['groups']): PlanBodyV2 => ({
  v: 2,
  focus: '',
  notes: '',
  place: 'Lakeside',
  arrivalBufferMin: 15,
  bring: [],
  players: ['p1'],
  groups,
  variants: {
    rain: null,
    main: {
      blocks: [
        { id: 'w', kind: 'team', title: 'Warm-up', len: 30, coach: null, note: '', place: 'Range', drill: null },
        { id: 'c', kind: 'team', title: 'Chipping', len: 30, coach: null, note: '', place: 'Short game area', drill: null },
      ],
    },
  },
});
const start = new Date('2026-11-05T19:00:00Z');

describe('Run with nobody grouped', () => {
  it('draws one Everyone row with Now and Next, never Done during practice', () => {
    const rows = runRows(body([]), start, start.getTime() + 10 * 60_000);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: 'all', name: 'Everyone', now: { place: 'Range' }, next: { place: 'Short game area' } });
  });
  it('the team timeline runs block after block', () => {
    expect(teamStops(body([]), start).map((s) => s.start.toISOString())).toEqual([start.toISOString(), new Date(start.getTime() + 30 * 60_000).toISOString()]);
  });
  it('after the last block there is nothing now', () => {
    expect(runRows(body([]), start, start.getTime() + 61 * 60_000)[0]?.now).toBeNull();
  });
  it('with groups, one row a group with players', () => {
    const rows = runRows(body([{ id: 'A', name: 'A', players: ['p1'], savedGroupId: null }, { id: 'B', name: 'B', players: [], savedGroupId: null }]), start, start.getTime());
    expect(rows.map((r) => r.id)).toEqual(['A']);
  });
});

describe('Publish waits for a clean save (RULES R9)', () => {
  it('says why for failed, offline and stale; nothing while a save runs, since Publish waits for it', () => {
    expect(publishHeldLine('failed')).toMatch(/didn’t save/);
    expect(publishHeldLine('offline')).toMatch(/offline/);
    expect(publishHeldLine('stale')).toMatch(/Another coach/);
    expect(publishHeldLine('saving')).toBeNull();
    expect(publishHeldLine('saved')).toBeNull();
  });
});
