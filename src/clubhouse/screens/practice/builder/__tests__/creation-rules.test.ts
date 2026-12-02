import { describe, expect, it } from 'vitest';
import { validatePlan, type CourseBlock, type OwnBlock, type PlanBodyV2, type StationsBlock } from '@/lib/coachhelm/v3/practice-plan/model';
import { addBlock, blocksOf, emptyBody, fillGroups, makeBlock, onRoster } from '../builder-model';
import { PLAN_STARTERS } from '../../starters';

/** RULES R6 to R8 (practice audit, 1 Dec 2026): what a new plan starts with, whatever it starts from. */
const ROSTER = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'];

/** Every plan player in exactly one group, and every group in every Stations block's rotation (R7). */
function covered(body: PlanBodyV2) {
  const all = body.groups.flatMap((g) => g.players);
  expect(new Set(all).size, 'no player in two groups').toBe(all.length);
  expect([...all].sort(), 'every player in a group').toEqual([...body.players].sort());
  expect(body.groups.every((g) => g.players.length > 0), 'no empty group').toBe(true);
  for (const b of blocksOf(body)) if (b.kind === 'stations') expect([...b.groupIds].sort(), `${b.title} rotates every group`).toEqual(body.groups.map((g) => g.id).sort());
}

describe('R7: groups always cover stations', () => {
  it('every GolfHelm starter with stations makes as many groups as its rotation has stations, and fills them from the roster', () => {
    for (const s of PLAN_STARTERS) {
      const stations = blocksOf(s.body).filter((b): b is StationsBlock => b.kind === 'stations');
      if (!stations.length) {
        expect(s.body.groups, s.name).toEqual([]);
        continue;
      }
      expect(s.body.groups.length, s.name).toBe(Math.max(...stations.map((b) => b.stations.length)));
      for (const b of stations) expect(b.groupIds.length, `${s.name}: ${b.title}`).toBe(s.body.groups.length);
      const made = fillGroups(onRoster(s.body, ROSTER));
      covered(made);
      expect(validatePlan(made).errors.filter((e) => /group/i.test(e.message)), s.name).toEqual([]);
    }
  });

  it('Class-day 75 rotates both its groups (it had a third group that never rotated)', () => {
    const day = PLAN_STARTERS.find((s) => s.id === 'class-day-75')!;
    expect(day.body.groups.map((g) => g.id)).toEqual(['g1', 'g2']);
  });

  it('splits the roster evenly in its order, and the groups differ by at most one', () => {
    const made = fillGroups(onRoster(PLAN_STARTERS.find((s) => s.id === 'three-stations')!.body, ROSTER));
    expect(made.groups.map((g) => g.players)).toEqual([
      ['p1', 'p4', 'p7'],
      ['p2', 'p5'],
      ['p3', 'p6'],
    ]);
  });

  it('uses the team’s saved groups when they split the team without overlap, and adds anyone left out to the smallest', () => {
    const src = PLAN_STARTERS.find((s) => s.id === 'three-stations')!.body;
    const saved = [
      { id: 'sa', name: 'Varsity', playerIds: ['p1', 'p2', 'p3', 'gone'] },
      { id: 'sb', name: 'JV', playerIds: ['p4', 'p5'] },
    ];
    const made = fillGroups(onRoster(src, ROSTER), saved);
    expect(made.groups.map((g) => g.savedGroupId)).toEqual(['sa', 'sb']);
    expect(made.groups.map((g) => g.players)).toEqual([
      ['p1', 'p2', 'p3', 'p7'],
      ['p4', 'p5', 'p6'],
    ]);
    covered(made);
  });

  it('ignores saved groups that overlap, and splits the roster instead', () => {
    const src = PLAN_STARTERS.find((s) => s.id === 'class-day-75')!.body;
    const saved = [
      { id: 'sa', name: 'Putters', playerIds: ['p1', 'p2'] },
      { id: 'sb', name: 'Seniors', playerIds: ['p2', 'p3'] },
    ];
    const made = fillGroups(onRoster(src, ROSTER), saved);
    expect(made.groups.every((g) => g.savedGroupId === null)).toBe(true);
    covered(made);
  });

  it('refills a copy whose group lost everyone, and places a new player in a copy whose groups still hold people', () => {
    const base = fillGroups(onRoster(PLAN_STARTERS.find((s) => s.id === 'class-day-75')!.body, ['a', 'b', 'c', 'd']));
    expect(base.groups.map((g) => g.players)).toEqual([
      ['a', 'c'],
      ['b', 'd'],
    ]);
    const joined = fillGroups(onRoster(base, ['a', 'b', 'c', 'd', 'e']));
    expect(joined.groups.map((g) => g.players)).toEqual([
      ['a', 'c', 'e'],
      ['b', 'd'],
    ]);
    const emptied = fillGroups(onRoster(base, ['a', 'c', 'x']));
    covered(emptied);
  });

  it('ignores more saved groups than the rotation has stations, so no group sits out', () => {
    const src = PLAN_STARTERS.find((s) => s.id === 'class-day-75')!.body;
    const saved = ['a', 'b', 'c'].map((id, i) => ({ id, name: id, playerIds: [ROSTER[i]!] }));
    const made = fillGroups(onRoster(src, ROSTER), saved);
    expect(made.groups).toHaveLength(2);
    covered(made);
  });

  it('leaves a plan with no groups and no stations as it is', () => {
    const body = emptyBody('', ROSTER, false);
    expect(fillGroups(body)).toBe(body);
  });
});

describe('R6: a source is put on today’s roster', () => {
  it('drops a player who left from players, groups, own-work lines and pairings, and keeps the rest', () => {
    const source: PlanBodyV2 = {
      ...emptyBody('', ['p1', 'gone'], false),
      groups: [{ id: 'g1', name: 'A', players: ['p1', 'gone'], savedGroupId: null }],
    };
    const own: OwnBlock = { ...(makeBlock('own', source, 'o') as OwnBlock), lines: { p1: 'Wedges', gone: 'Driver' } };
    const course: CourseBlock = { ...(makeBlock('course', source, 'c') as CourseBlock), pairings: [{ teeMin: 0, players: ['p1', 'gone'] }, { teeMin: 10, players: ['gone'] }] };
    const out = onRoster(addBlock(addBlock(source, own), course), ['p1', 'new']);
    expect(out.players).toEqual(['p1', 'new']);
    expect(out.groups[0]!.players).toEqual(['p1']);
    const [o, c] = blocksOf(out) as [OwnBlock, CourseBlock];
    expect(o.lines).toEqual({ p1: 'Wedges' });
    expect(c.pairings).toEqual([{ teeMin: 0, players: ['p1'] }]);
  });

  it('R8: keeps a drill reference even when the bank no longer has it', () => {
    const team = { ...makeBlock('team', emptyBody('', [], false), 't'), drill: { src: 'team' as const, id: 'archived-drill' } };
    const out = onRoster(addBlock(emptyBody('', [], false), team), []);
    expect(blocksOf(out)[0]).toMatchObject({ drill: { src: 'team', id: 'archived-drill' } });
  });
});

describe('a new block’s defaults', () => {
  const body = emptyBody('Lakeside range', ROSTER, false);
  it('names the first Team block Warm-up, leaves a later one for the coach to name, and carries the plan’s place', () => {
    const first = makeBlock('team', body, 'a');
    expect(first).toMatchObject({ title: 'Warm-up', len: 15, place: 'Lakeside range' });
    const later = makeBlock('team', addBlock(body, first), 'b');
    expect(later).toMatchObject({ title: '', len: 20, place: 'Lakeside range' });
  });
  it('names other kinds in plain words', () => {
    expect(makeBlock('stations', body).title).toBe('Stations');
    expect(makeBlock('course', body)).toMatchObject({ title: 'Holes 1 to 6', holeFrom: 1, holeTo: 6 });
    expect(makeBlock('own', body)).toMatchObject({ title: 'Own work', place: 'Lakeside range' });
    expect(makeBlock('break', body)).toMatchObject({ title: 'Break', len: 10 });
  });
  it('fits what is left of the practice, in steps of 5, never under 5', () => {
    expect(makeBlock('course', body, 'c', 42).len).toBe(40);
    expect(makeBlock('course', body, 'c', 3).len).toBe(60);
    expect(makeBlock('break', body, 'b', 90).len).toBe(10);
  });
});
