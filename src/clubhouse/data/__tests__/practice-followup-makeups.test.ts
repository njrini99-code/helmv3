import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * RULES F4, the player's make-up cards on Practice home. The card is the make-up's only surface, so every open card carries its
 * blocks (Codex review, Dec 2026: only the first three were read, and a fourth showed a title and Mark done only). A stand-in for
 * Supabase, not a database test; synthetic ids only.
 */
type Row = Record<string, unknown>;
const makeups: Row[] = [];
const viewed: string[] = [];

const body = (planId: string) => ({
  v: 2,
  focus: '',
  notes: '',
  place: 'Lakeside',
  arrivalBufferMin: 15,
  bring: [],
  players: ['p1'],
  groups: [],
  blocks: [{ id: `b-${planId}`, kind: 'team', title: `Putting for ${planId}`, len: 20, coach: null, note: 'Ten from six feet', place: 'Green', drill: null }],
});
function rpc(fn: string, args: { p_plan_id?: string }) {
  if (fn === 'golf_practice_my_makeups') return Promise.resolve({ data: makeups, error: null });
  if (fn === 'golf_practice_plan_player_view') {
    viewed.push(args.p_plan_id!);
    return Promise.resolve({ data: [{ plan_id: args.p_plan_id, version: 1, title: 'Make-up', body: body(args.p_plan_id!) }], error: null });
  }
  return Promise.resolve({ data: null, error: { message: `unexpected ${fn}` } });
}
function from() {
  const chain = { select: () => chain, eq: () => chain, then: (done: (r: { data: Row[]; error: null }) => unknown) => Promise.resolve({ data: [], error: null }).then(done) };
  return chain;
}
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ from, rpc }) }));
vi.mock('../../lib/track-server', () => ({ chLogServer: vi.fn() }));
vi.mock('../season', () => ({ loadTeamZone: async () => 'America/New_York' }));

import { loadMyMakeups } from '../practice-followup';

beforeEach(() => {
  makeups.length = 0;
  viewed.length = 0;
});

describe('a player’s make-up cards', () => {
  it('every open card has its blocks, the fourth and fifth too', async () => {
    for (const n of [1, 2, 3, 4, 5]) makeups.push({ plan_id: `mk-${n}`, title: `Make-up · Thursday ${n}`, due_on: '2099-01-0' + n, completed_at: null, live_version: 1, minutes: 20 });
    const cards = (await loadMyMakeups('t-1', 'p1')) ?? []; // null is a failed read (CH-17215): it fails the checks below
    expect(cards.map((c) => c.id)).toEqual(['mk-1', 'mk-2', 'mk-3', 'mk-4', 'mk-5']);
    for (const c of cards) expect(c.stops).toEqual([{ key: `b-${c.id}`, title: `Putting for ${c.id}`, minutes: 20, place: 'Green', line: 'Ten from six feet' }]);
  });

  it('a done card reads no blocks: it shows none', async () => {
    makeups.push({ plan_id: 'mk-open', title: 'Make-up · Open', due_on: '2099-01-01', completed_at: null, live_version: 1, minutes: 20 });
    makeups.push({ plan_id: 'mk-done', title: 'Make-up · Done', due_on: '2099-01-02', completed_at: '2026-12-01T12:00:00Z', live_version: 1, minutes: 20 });
    const cards = (await loadMyMakeups('t-1', 'p1')) ?? []; // null is a failed read (CH-17215): it fails the checks below
    expect(viewed).toEqual(['mk-open']);
    expect(cards.find((c) => c.id === 'mk-done')).toMatchObject({ done: true, stops: null });
  });
});
