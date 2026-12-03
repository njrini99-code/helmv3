import { describe, expect, it } from 'vitest';
import { tourFixture } from '../../preview/fixtures-tournaments';
import { rowsOf } from '../../__tests__/tournament-rows';
import { lineupStateOf, roundStatusOf, shapeEvent } from '../tournaments-shape';
import { publishBlock, shortHanded } from '../../screens/tournaments/lineup-model';
import type { LineupDraft } from '../../screens/tournaments/lineup-model';

/**
 * The Tournaments audit fixes (2026-12-01) that live in the pure shaping and the lineup model: a washed-out round
 * doesn't count (T6), our own field row alone is no field (bug 3), a save after publishing is flagged until the next
 * publish (T3), and a short-handed lineup publishes once the counting spots are set (bug 9). Fixed clock: no test
 * reads today's date.
 */
const NOW = '2026-10-14T16:00:00.000Z';
const fixture = tourFixture('ready').desks.e33!.event;

describe('a cancelled (washed-out) round', () => {
  it('reads as closed, and never counts toward the team or the event', () => {
    expect(roundStatusOf('cancelled', false)).toBe('final');
    expect(roundStatusOf('cancelled', true)).toBe('official');
    const raw = rowsOf(fixture, { official: false });
    const last = Math.max(...raw.rounds.map((r) => r.round_number));
    raw.rounds = raw.rounds.map((r) => (r.round_number === last ? { ...r, status: 'cancelled' as const } : r));
    const shaped = shapeEvent(raw, NOW);
    // Oakmont is 287, 286, 285: with round 3 washed out the event is the first two rounds only.
    expect(shaped.team.rounds.map((r) => r.total)).toEqual([287, 286]);
    expect(shaped.team.result?.total).toBe(573);
    expect(shaped.rounds.find((r) => r.number === last)?.cancelled).toBe('washed_out');
    expect(shaped.status).toBe('complete');
  });

  it('counts for nobody in the field: opponents drop its scores and the field par drops its par', () => {
    const raw = rowsOf(fixture, { official: false });
    raw.rounds = raw.rounds.map((r) => (r.round_number === 3 ? { ...r, status: 'cancelled' as const } : r));
    const teams = shapeEvent(raw, NOW).field!.teams;
    const harbor = teams.find((x) => x.name === 'Harbor State')!;
    const us = teams.find((x) => x.us)!;
    // Harbor State entered 282, 283, 286: the 286 stays in its column as a record but is no part of its total.
    expect(harbor.rounds).toEqual([282, 283, 286]);
    expect(harbor.total).toBe(565);
    // Two rounds of par 72, four counting: 576.
    expect(harbor.toPar).toBe(-11);
    expect(us.total).toBe(573);
    expect(us.toPar).toBe(-3);
    // 565 Harbor State, 571 Pine Valley, then us level with Northfield on 573.
    expect(us.place).toBe('T3');
  });
});

describe('the field', () => {
  it('our own row alone is no field (no "1st of 1")', () => {
    const raw = rowsOf(fixture);
    raw.fieldTeams = raw.fieldTeams.filter((f) => f.is_us);
    expect(raw.fieldTeams).toHaveLength(1);
    const shaped = shapeEvent(raw, NOW);
    expect(shaped.field).toBeNull();
    expect(shaped.finish).toBeNull();
  });

  it('marks only a place the coach entered as the host’s, so the field sheet never saves a calculated one', () => {
    const raw = rowsOf(fixture);
    const entered = raw.fieldTeams.find((f) => !f.is_us)!;
    raw.fieldTeams = raw.fieldTeams.map((f) => (f.id === entered.id ? { ...f, final_place: 6, final_place_tied: true } : f));
    const teams = shapeEvent(raw, NOW).field!.teams;
    expect(teams.find((x) => x.id === entered.id)).toMatchObject({ place: 'T6', placeN: 6, hostPlace: { n: 6, tied: true } });
    const calculated = teams.filter((x) => x.id !== entered.id);
    expect(calculated.every((x) => x.placeN != null && x.hostPlace === null)).toBe(true);
  });
});

describe('the published lineup', () => {
  const raw = rowsOf(fixture);
  const t = { ...raw.t, lineup_locked_at: null, lineup_published_at: '2026-10-10T12:00:00.000Z' };
  const format = { kind: '5c4' as const, players: 5, counting: 4, holes: 18 as const };

  it('flags a save made after the publish until the coach publishes again', () => {
    const before = raw.entries.map((e) => ({ ...e, created_at: '2026-10-10T11:00:00.000Z' }));
    expect(lineupStateOf(t, raw.rounds, before, format, NOW).unpublished).toBeUndefined();
    const after = raw.entries.map((e) => ({ ...e, created_at: '2026-10-11T09:00:00.000Z' }));
    expect(lineupStateOf(t, raw.rounds, after, format, NOW)).toMatchObject({ status: 'published', unpublished: true });
  });

  it('a locked lineup is never flagged (the round snapshot is what players see)', () => {
    const after = raw.entries.map((e) => ({ ...e, created_at: '2026-10-11T09:00:00.000Z' }));
    expect(lineupStateOf({ ...t, lineup_locked_at: '2026-10-12T00:00:00.000Z' }, raw.rounds, after, format, NOW).unpublished).toBeUndefined();
  });
});

describe('a short-handed lineup (T3)', () => {
  const draft = (slots: Array<string | null>): LineupDraft => ({ slots, alternate: null, individuals: [] }) as unknown as LineupDraft;

  it('publishes once the counting spots are set, with a warning', () => {
    const four = draft(['a', 'b', 'c', 'd', null]);
    expect(publishBlock(four, [], 4)).toBeNull();
    expect(shortHanded(four)).toBe('Short-handed: 4 of 5 spots set. You can still publish; every score counts.');
  });

  it('still waits below the counting number, and a full lineup has no warning', () => {
    expect(publishBlock(draft(['a', 'b', 'c', null, null]), [], 4)).toBe('Set at least 4 spots to publish: 4 count toward the team score (3 of 5 set).');
    expect(shortHanded(draft(['a', 'b', 'c', 'd', 'e']))).toBeNull();
  });
});
