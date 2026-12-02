import { describe, expect, it } from 'vitest';
import { chCsv } from '../../lib/csv';
import type { PlanArea, PlanBlock } from '@/lib/coachhelm/v3/practice-plan/model';
import {
  addDays,
  areaMix,
  blockBuckets,
  hoursCsv,
  hoursWeeks,
  insightWindow,
  mondayOf,
  ownByPlayer,
  splitMinutes,
  toInsightPractice,
  wholePercents,
} from '../practice-insights-shape';

/** Practice insights' sums (RULES.md E, F1 and F2): pure, synthetic plans only. */

const NY = 'America/New_York';
const base = { coach: null, note: '' };
const areaOf = (r: { id: string }) => (r.id === 'none' ? null : (r.id as PlanArea));
const team = (len: number, drill: string | null, extra: Record<string, unknown> = {}): PlanBlock => ({ id: `t${len}${drill}`, kind: 'team', title: 'Block', len, place: '', drill: drill ? { src: 'team', id: drill } : null, ...base, ...extra }) as PlanBlock;
const stations = (len: number, drills: Array<string | null>, extra: Record<string, unknown> = {}): PlanBlock =>
  ({ id: 's', kind: 'stations', title: 'Rotation', len, stations: drills.map((d, i) => ({ id: `st${i}`, place: '', coach: null, drill: d ? { src: 'lib', id: d } : null, note: '' })), groupIds: [], turnMin: 20, moveMin: 5, turns: drills.length, grid: null, ...base, ...extra }) as PlanBlock;
const own = (len: number): PlanBlock => ({ id: `o${len}`, kind: 'own', title: 'Own work', len, place: '', lines: {}, ...base });
const brk = (len: number): PlanBlock => ({ id: `b${len}`, kind: 'break', title: 'Break', len, place: '', ...base });

const practice = (start: string, blocks: PlanBlock[], opts: { now?: string; players?: string[]; allDay?: boolean; day?: string } = {}) =>
  toInsightPractice({ planId: `p-${start}`, title: 'Practice', blocks, players: opts.players ?? ['a', 'b'], event: { start, allDay: !!opts.allDay, day: opts.day }, zone: NY, now: Date.parse(opts.now ?? '2026-12-31T00:00:00Z'), areaOf });

describe('where a minute goes', () => {
  it('a team block takes its drill’s area, else the block’s own area, else Unassigned: never a guess from its title', () => {
    expect(blockBuckets(team(30, 'putting'), areaOf)).toEqual([['putting', 30]]);
    expect(blockBuckets(team(30, null, { area: 'bunker', title: 'Putting games' }), areaOf)).toEqual([['bunker', 30]]);
    expect(blockBuckets(team(30, 'none', { title: 'Putting games' }), areaOf)).toEqual([['unassigned', 30]]);
    expect(blockBuckets(team(30, null, { area: 'not-an-area' }), areaOf)).toEqual([['unassigned', 30]]);
  });

  it('a stations block splits its minutes across its stations by each station’s drill, in whole minutes that add up to the block', () => {
    const out = blockBuckets(stations(70, ['putting', 'approach', null]), areaOf);
    expect(out).toEqual([
      ['putting', 24],
      ['approach', 23],
      ['unassigned', 23],
    ]);
    expect(out.reduce((a, [, m]) => a + m, 0)).toBe(70);
    // A station with no drill takes the block's own area before Unassigned.
    expect(blockBuckets(stations(40, ['tee', null], { area: 'short_game' }), areaOf)).toEqual([
      ['tee', 20],
      ['short_game', 20],
    ]);
    expect(splitMinutes(10, 3)).toEqual([4, 3, 3]);
  });

  it('own work, breaks and course blocks are their own buckets', () => {
    expect(blockBuckets(own(45), areaOf)).toEqual([['own', 45]]);
    expect(blockBuckets(brk(10), areaOf)).toEqual([['break', 10]]);
    const nine: PlanBlock = { id: 'c', kind: 'course', title: 'Nine', len: 150, holeFrom: 1, holeTo: 9, format: 'stroke', pairings: [], qualifierId: null, ...base };
    expect(blockBuckets(nine, areaOf)).toEqual([['course', 150]]);
  });
});

describe('a practice', () => {
  it('runs as long as its blocks, whatever its event says, and the buckets add up to it', () => {
    const p = practice('2026-11-10T20:00:00Z', [team(30, 'putting'), stations(70, ['approach', 'tee', null]), own(20), brk(10)]);
    expect(p.minutes).toBe(130);
    expect(Object.values(p.buckets).reduce((a, m) => a + (m ?? 0), 0)).toBe(p.minutes);
    expect(p).toMatchObject({ day: '2026-11-10', start: '3:00 PM', end: '5:10 PM', ownMinutes: 20, breakMinutes: 10, endsNextDay: false });
  });

  it('a practice that runs past midnight stays on the day and week it starts, and says its end is the next day', () => {
    // Sunday 1 Nov 2026, 10:30 PM in New York, for two hours: it ends Monday 2 Nov at 12:30 AM.
    const p = practice('2026-11-02T03:30:00Z', [team(120, 'putting')]);
    expect(p).toMatchObject({ day: '2026-11-01', start: '10:30 PM', end: '12:30 AM', endsNextDay: true, minutes: 120 });
    const weeks = hoursWeeks([p], '2026-10-26', '2026-11-08');
    expect(weeks.find((w) => w.monday === '2026-10-26')?.minutes).toBe(120);
    expect(weeks.find((w) => w.monday === '2026-11-02')?.minutes).toBe(0);
  });

  it('is dated in the team’s zone, not UTC', () => {
    // 9 PM in New York on Monday is Tuesday in UTC.
    expect(practice('2026-11-10T02:00:00Z', [team(60, 'tee')]).day).toBe('2026-11-09');
  });

  it('an all-day practice keeps the date it was written for and has no clock', () => {
    const p = practice('2026-11-12T00:00:00Z', [team(60, 'tee')], { allDay: true, day: '2026-11-12' });
    expect(p).toMatchObject({ day: '2026-11-12', allDay: true, start: null, end: null, minutes: 60 });
  });
});

describe('weeks', () => {
  it('are Monday to Sunday on the team’s calendar, across the fall-back week (26 Oct to 1 Nov 2026)', () => {
    expect(mondayOf('2026-11-01')).toBe('2026-10-26');
    expect(mondayOf('2026-10-26')).toBe('2026-10-26');
    expect(addDays('2026-10-26', 7)).toBe('2026-11-02');
    // Saturday 31 Oct (EDT) and Sunday 1 Nov after the clocks went back (EST), both 3 PM: one week.
    const sat = practice('2026-10-31T19:00:00Z', [team(60, 'putting')]);
    const sun = practice('2026-11-01T20:00:00Z', [team(90, 'tee')]);
    const mon = practice('2026-11-02T20:00:00Z', [team(30, 'tee')]);
    expect([sat.start, sun.start]).toEqual(['3:00 PM', '3:00 PM']);
    const weeks = hoursWeeks([sat, sun, mon], '2026-10-26', '2026-11-08');
    expect(weeks.map((w) => [w.monday, w.minutes])).toEqual([
      ['2026-11-02', 30],
      ['2026-10-26', 150],
    ]);
  });

  it('and across spring forward (Sunday 8 Mar 2026)', () => {
    expect(mondayOf('2026-03-08')).toBe('2026-03-02');
    expect(insightWindow('2026-03-10', 2)).toEqual({ weeks: 2, from: '2026-03-02', to: '2026-03-15', priorFrom: '2026-02-16', priorTo: '2026-03-01' });
  });

  it('a window is the last N whole weeks, this one included, and the same number before it', () => {
    expect(insightWindow('2026-11-26', 4)).toEqual({ weeks: 4, from: '2026-11-02', to: '2026-11-29', priorFrom: '2026-10-05', priorTo: '2026-11-01' });
  });

  it('a week with no practice is still listed, at zero minutes', () => {
    const weeks = hoursWeeks([], '2026-11-02', '2026-11-15');
    expect(weeks.map((w) => [w.monday, w.rows.length, w.minutes])).toEqual([
      ['2026-11-09', 0, 0],
      ['2026-11-02', 0, 0],
    ]);
  });
});

describe('the area mix', () => {
  const now = '2026-11-12T23:00:00Z';
  const list = [
    practice('2026-11-09T20:00:00Z', [team(60, 'putting'), team(30, 'none'), own(30), brk(10)], { now }),
    practice('2026-11-10T20:00:00Z', [stations(70, ['putting', 'approach', 'tee'])], { now }),
    // Not started yet: not in Insights.
    practice('2026-11-13T20:00:00Z', [team(500, 'tee')], { now }),
  ];

  it('counts what has started in the window, breaks left out, and its percents add up to 100', () => {
    const mix = areaMix(list, '2026-11-09', '2026-11-15');
    expect(mix.practices).toBe(2);
    expect(mix.breakMinutes).toBe(10);
    expect(mix.total).toBe(190);
    expect(mix.rows.map((r) => [r.bucket, r.minutes])).toEqual([
      ['putting', 84],
      ['approach', 23],
      ['tee', 23],
      ['unassigned', 30],
      ['own', 30],
    ]);
    expect(mix.rows.reduce((a, r) => a + r.pct, 0)).toBe(100);
    // Area minutes, own work and breaks are the session minutes Hours counts.
    const started = list.filter((p) => !p.upcoming);
    expect(mix.total + mix.breakMinutes).toBe(started.reduce((a, p) => a + p.minutes, 0));
  });

  it('an empty window is empty, not a row of zeros', () => {
    expect(areaMix(list, '2026-10-01', '2026-10-31')).toEqual({ practices: 0, total: 0, breakMinutes: 0, rows: [] });
    expect(wholePercents([0, 0])).toEqual([0, 0]);
  });

  it('own work is counted per player in the plan, and a player who left is not listed', () => {
    const p = [practice('2026-11-09T20:00:00Z', [own(30)], { now, players: ['a', 'gone'] }), practice('2026-11-10T20:00:00Z', [own(45)], { now, players: ['a', 'b'] })];
    const rows = ownByPlayer(p, [{ id: 'a', name: 'Ada' }, { id: 'b', name: 'Ben' }], '2026-11-09', '2026-11-15');
    expect(rows).toEqual([
      { id: 'a', name: 'Ada', minutes: 75, practices: 2 },
      { id: 'b', name: 'Ben', minutes: 45, practices: 1 },
    ]);
  });
});

describe('the hours CSV', () => {
  it('is one row a practice, oldest first, with figures as numbers and a coach’s title guarded', () => {
    const p = practice('2026-11-09T20:00:00Z', [team(60, 'putting'), own(30)], { now: '2026-11-09T19:00:00Z' });
    const file = hoursCsv(hoursWeeks([{ ...p, title: '=HYPERLINK("x")' }], '2026-11-09', '2026-11-15'), 'Demo University', { from: '2026-11-09', to: '2026-11-15' });
    expect(file.name).toBe('demo-university-planned-practice-hours-2026-11-09-2026-11-15.csv');
    expect(file.rows).toEqual([['2026-11-09', 'Mon', '2026-11-09', '3:00 PM', '4:30 PM', 90, 30, 1.5, 'Planned', '=HYPERLINK("x")', 1.5]]);
    // Written out, the title is text, never a formula.
    expect(chCsv(file.head, file.rows)).toContain(`"'=HYPERLINK(""x"")"`);
  });
});
