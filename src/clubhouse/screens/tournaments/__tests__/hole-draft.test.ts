import { describe, expect, it } from 'vitest';
import { holeDraftOf, reconcileHoleDraft } from '../hole-draft';
import type { gridFor } from '../import/grid';

/** KB-3 (owner pick, 3 Dec 2026): Enter holes' draft is offered back only over the cards it was typed over. */
type GridResult = ReturnType<typeof gridFor>;

const row = (playerId: string, saved: Array<number | null>, locked: 'submitted' | null = null) => ({ playerId, name: playerId, saved, locked, entered: null, status: 'ok' as const });
const grid = (roundNumber: number, rows: ReturnType<typeof row>[]): GridResult => ({ ok: true, grid: { roundNumber, roundEventId: `re${roundNumber}`, date: '2026-10-18', pars: [4, 5, 3], rows } });
const grids = (...gs: GridResult[]) => new Map(gs.map((g) => [g.ok ? g.grid.roundNumber : 0, g]));

describe('holeDraftOf', () => {
  it('keeps the typed cells with what each typed-in row had saved', () => {
    const g = grids(grid(1, [row('eli', [4, null, null]), row('jonah', [null, null, null])]));
    expect(holeDraftOf({ 1: { 'eli:2': '5' } }, g)).toEqual({ edits: { 1: { 'eli:2': '5' } }, over: { 1: { eli: [4, null, null] } } });
  });

  it('is nothing with nothing typed', () => {
    expect(holeDraftOf({}, grids())).toBeNull();
    expect(holeDraftOf({ 1: {} }, grids())).toBeNull();
  });
});

describe('reconcileHoleDraft', () => {
  const before = grids(grid(1, [row('eli', [4, null, null]), row('jonah', [null, null, null])]), grid(2, [row('eli', [null, null, null])]));
  const draft = holeDraftOf({ 1: { 'eli:2': '5', 'jonah:1': '5' }, 2: { 'eli:1': '4' } }, before)!;

  it.each([
    { name: 'the grid as it was: everything comes back', now: before, want: { edits: draft.edits, players: 2, setAside: 0 } },
    {
      name: 'a card saved since (Eli round 1) sets that row aside, the rest comes back',
      now: grids(grid(1, [row('eli', [4, 5, 3]), row('jonah', [null, null, null])]), grid(2, [row('eli', [null, null, null])])),
      want: { edits: { 1: { 'jonah:1': '5' }, 2: { 'eli:1': '4' } }, players: 2, setAside: 1 },
    },
    {
      name: 'a round submitted since sets its row aside',
      now: grids(grid(1, [row('eli', [4, null, null]), row('jonah', [null, null, null], 'submitted')]), grid(2, [row('eli', [null, null, null])])),
      want: { edits: { 1: { 'eli:2': '5' }, 2: { 'eli:1': '4' } }, players: 1, setAside: 1 },
    },
    {
      name: 'a player no longer in the round, or a round gone, is set aside',
      now: grids(grid(1, [row('eli', [4, null, null])])),
      want: { edits: { 1: { 'eli:2': '5' } }, players: 1, setAside: 2 },
    },
  ])('$name', ({ now, want }) => {
    expect(reconcileHoleDraft(draft, now)).toEqual(want);
  });
});
