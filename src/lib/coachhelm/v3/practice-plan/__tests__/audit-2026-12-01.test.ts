import { describe, expect, it } from 'vitest';
import { toSheetModel } from '@/clubhouse/screens/coachhelm/plan/sheet/plan-sheet-model';
import { extendedEnd, keepActivePlayers, liftHelperNotes, parseVersionBody, pathFor, restoreLiveBody, validatePlan, type PlanBodyV2, type PlanWhy } from '../model';
import { COPIED_DRILL_DEFAULT_MIN, libraryDrillCopy } from '../library-kinds';

/** The plan model's fixes from the Practice audit of 1 Dec 2026 and its RULES.md (R7, R10, R13). */
const body = (over: Partial<PlanBodyV2> = {}): PlanBodyV2 => ({
  v: 2,
  focus: 'Lag',
  notes: '',
  place: 'Lakeside',
  arrivalBufferMin: 15,
  bring: [],
  players: ['p1', 'p2'],
  groups: [
    { id: 'A', name: 'A', players: ['p1'], savedGroupId: null },
    { id: 'B', name: 'B', players: ['p2'], savedGroupId: null },
  ],
  variants: {
    rain: null,
    main: {
      blocks: [
        { id: 'w', kind: 'team', title: 'Warm-up', len: 30, coach: null, note: 'Loosen up before speed work.', place: 'Range', drill: null },
        { id: 's', kind: 'stations', title: 'Rotation', len: 40, coach: null, note: '', stations: [{ id: 's1', place: 'Back', coach: null, drill: null, note: '' }, { id: 's2', place: 'Front', coach: null, drill: null, note: '' }], groupIds: ['A', 'B'], turnMin: 20, moveMin: 0, turns: 2, grid: null },
        { id: 'o', kind: 'own', title: 'Own work', len: 20, coach: null, note: '', place: 'Range', lines: { p1: 'Wedges', p2: 'Putts' } },
      ],
    },
  },
  ...over,
});
const start = new Date('2026-11-05T19:00:00Z');
const routine: PlanWhy = { aim: '', because: null, sources: [], lean: null, routine: true } as unknown as PlanWhy;
const sheet = (b: PlanBodyV2, why: Record<string, PlanWhy>, copy: 'coach' | 'player', viewer?: string) =>
  toSheetModel({ body: b, why, title: 'T', team: 'Team', start, end: null, zone: 'America/Los_Angeles', coaches: [], names: new Map(), state: '' }, copy, viewer);

describe('P0 · the helper’s reasoning never reaches a player', () => {
  it('a draft saved before the fix has its reasoning lifted out of the note on load', () => {
    const lifted = liftHelperNotes(body(), { w: routine });
    expect(lifted.moved).toBe(1);
    expect(lifted.body.variants.main.blocks[0]?.note).toBe('');
    expect(lifted.why.w?.note).toBe('Loosen up before speed work.');
  });
  it('the player copy has no reasoning; the coach copy draws it as the Why', () => {
    const lifted = liftHelperNotes(body(), { w: routine });
    const player = sheet(lifted.body, lifted.why, 'player', 'p1');
    expect(JSON.stringify(player)).not.toContain('Loosen up');
    expect(JSON.stringify(pathFor(lifted.body, 'p1', start))).not.toContain('Loosen up');
    expect(sheet(lifted.body, lifted.why, 'coach').rows[0]?.why).toBe('Loosen up before speed work.');
  });
  it('a coach’s own note on a block that already has a Why note stays where players read it', () => {
    const why = { w: { ...routine, note: 'Helper reason' } as PlanWhy };
    expect(liftHelperNotes(body(), why).moved).toBe(0);
  });
});

describe('P1 · a player who left the team doesn’t lock the plan', () => {
  it('drops them from players, groups, pairings and Own work lines', () => {
    const kept = keepActivePlayers(body(), new Set(['p1']));
    expect(kept.dropped).toBe(1);
    expect(kept.body.players).toEqual(['p1']);
    expect(kept.body.groups.map((g) => g.players)).toEqual([['p1'], []]);
    const own = kept.body.variants.main.blocks[2];
    expect(own?.kind === 'own' && own.lines).toEqual({ p1: 'Wedges' });
  });
  it('changes nothing when everyone is still on the team', () => {
    const b = body();
    expect(keepActivePlayers(b, new Set(['p1', 'p2'])).body).toBe(b);
  });
});

describe('R7 · groups always cover stations', () => {
  const codes = (b: PlanBodyV2) => validatePlan(b).errors.map((e) => e.code);
  it('a clean plan has no errors', () => {
    expect(validatePlan(body()).errors).toEqual([]);
  });
  it('a Stations block with no groups at all is an error', () => {
    expect(codes(body({ groups: [] }))).toContain('CH-17104');
  });
  it('a plan player in no group is an error when there is a Stations block', () => {
    const b = body({ players: ['p1', 'p2', 'p3'] });
    expect(validatePlan(b).errors.some((e) => e.code === 'CH-17105')).toBe(true);
  });
  it('without a Stations block a player outside the groups is only a warning', () => {
    const b = body({ players: ['p1', 'p2', 'p3'] });
    b.variants.main.blocks = b.variants.main.blocks.filter((x) => x.kind !== 'stations');
    const r = validatePlan(b);
    expect(r.errors.some((e) => e.code === 'CH-17105')).toBe(false);
    expect(r.warnings.some((e) => e.code === 'CH-17105')).toBe(true);
  });
  it('an empty group is an error', () => {
    const b = body({ players: ['p1'], groups: [{ id: 'A', name: 'A', players: ['p1'], savedGroupId: null }, { id: 'B', name: 'B', players: [], savedGroupId: null }] });
    expect(validatePlan(b).errors.some((e) => e.message === 'Group B has no players.')).toBe(true);
  });
  it('a group left out of the rotation is an error', () => {
    const b = body();
    const s = b.variants.main.blocks[1];
    if (s?.kind === 'stations') s.groupIds = ['A'];
    expect(validatePlan(b).errors.some((e) => e.message.startsWith('Group B isn’t in Rotation'))).toBe(true);
  });
});

describe('R10 · time past the end is a warning, per block, with a way to extend', () => {
  const end = new Date(start.getTime() + 60 * 60_000);
  it('names each block that runs past the end, and is never an error', () => {
    const r = validatePlan(body(), { eventStart: start, eventEnd: end, zone: 'America/Los_Angeles' });
    expect(r.errors).toEqual([]);
    expect(r.warnings.filter((w) => w.code === 'CH-17106' && w.blockId).map((w) => w.blockId)).toEqual(['s', 'o']);
  });
  it('extends to the plan’s end, rounded up to 5 minutes; none when it fits or has no end', () => {
    expect(extendedEnd(body(), start, end)?.toISOString()).toBe(new Date(start.getTime() + 90 * 60_000).toISOString());
    expect(extendedEnd(body(), start, new Date(start.getTime() + 90 * 60_000))).toBeNull();
    expect(extendedEnd(body(), start, null)).toBeNull();
  });
});

describe('R13 · Discard edits restores what players have', () => {
  it('puts the live layout back with every player’s Own work lines, keeping the draft’s rain layout', () => {
    const live = parseVersionBody({ ...body(), blocks: body().variants.main.blocks })!;
    const draft = body({ focus: 'Edited', variants: { main: { blocks: [] }, rain: { blocks: [] } } });
    const restored = restoreLiveBody(draft, live, [{ block_id: 'o', player_id: 'p1', line: 'Wedges' }, { block_id: 'o', player_id: 'p2', line: 'Putts' }]);
    expect(restored.focus).toBe('Lag');
    expect(restored.variants.main).toEqual(body().variants.main);
    expect(restored.variants.rain).toEqual({ blocks: [] });
  });
});

describe('F · a coach and a player read the same times', () => {
  it('every block starts at the same clock on the coach’s sheet, the player’s sheet and the player’s path', () => {
    const b = body();
    const coach = sheet(b, {}, 'coach').rows.map((r) => [r.id, r.start]);
    const player = sheet(b, {}, 'player', 'p1').rows.map((r) => [r.id, r.start]);
    expect(player).toEqual(coach);
    const path = pathFor(b, 'p1', start);
    for (const id of ['w', 's', 'o']) {
      const first = path.find((p) => p.blockId === id);
      const row = coach.find(([rid]) => rid === id);
      expect(first && row && first.start.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Los_Angeles' }).replace(/\s?[AP]M$/, '')).toBe(row?.[1]);
    }
  });
});

describe('P2 · a library drill copied into a plan', () => {
  it('maps its area and kind, and gives a missing length the default', () => {
    const c = libraryDrillCopy({ title: '  Gate putting ', category: 'putting', duration_min: null, description: null });
    expect(c.name).toBe('Gate putting');
    expect([c.area, c.kind]).toEqual(['putting', 'skill']);
    expect(libraryDrillCopy({ title: 'x', category: 'unknown', duration_min: 20, description: null }).area).toBe('short_game');
    expect(c.minutes).toBe(COPIED_DRILL_DEFAULT_MIN);
    expect(c.minutes).toBeGreaterThanOrEqual(1);
    expect(c.minutes).toBeLessThanOrEqual(180);
  });
  it('clamps a length outside 1 to 180', () => {
    expect(libraryDrillCopy({ title: 'x', category: null, duration_min: 400, description: null }).minutes).toBe(180);
    expect(libraryDrillCopy({ title: 'x', category: null, duration_min: 0, description: null }).minutes).toBeGreaterThanOrEqual(1);
  });
});
