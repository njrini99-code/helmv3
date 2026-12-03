import { describe, expect, it, vi } from 'vitest';

type Row = { id: string; player_id: string; team_id: string; state: string; creator_role: 'coach' | 'player'; shared_with_coach: boolean; ends_at: string };
const world = vi.hoisted(() => ({ rows: [] as unknown[] }));

/** A small real filter over `world.rows`: eq, in and the one `or` the loader writes, so what comes back is what the query would keep. */
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: () => {
      const keep: Array<(r: Row) => boolean> = [];
      const q: Record<string, unknown> = {
        select: () => q,
        in: (col: string, values: string[]) => (keep.push((r) => values.includes(String(r[col as keyof Row]))), q),
        eq: (col: string, value: unknown) => (keep.push((r) => r[col as keyof Row] === value), q),
        or: (expr: string) => {
          const clauses = expr.split(',').map((c) => c.split('.'));
          keep.push((r) => clauses.some(([col, op, value]) => op === 'eq' && String(r[col as keyof Row]) === value));
          return q;
        },
        order: async () => ({ data: (world.rows as Row[]).filter((r) => keep.every((k) => k(r))), error: null }),
      };
      return q;
    },
  }),
}));

import { loadActiveGoalsForPlayers } from '../loader';

const goal = (id: string, over: Partial<Row>): Row => ({ id, player_id: 'p1', team_id: 'team-1', state: 'active', creator_role: 'coach', shared_with_coach: false, ends_at: '2026-12-31', ...over });

describe('loadActiveGoalsForPlayers: a coach never gets a goal a coach may not see (audit sweep 2026-12-02)', () => {
  it('keeps this team’s coach-set and shared goals; drops a player-private goal and another team’s goals', async () => {
    world.rows = [
      goal('coach-set', {}),
      goal('shared', { creator_role: 'player', shared_with_coach: true }),
      goal('private', { creator_role: 'player', shared_with_coach: false }),
      goal('other-team-coach-set', { team_id: 'team-2' }),
      goal('other-team-shared', { team_id: 'team-2', creator_role: 'player', shared_with_coach: true }),
      goal('achieved', { state: 'achieved' }),
    ];
    const goals = await loadActiveGoalsForPlayers(['p1', 'p2'], 'team-1');
    expect(goals.get('p1')?.map((g) => g.id).sort()).toEqual(['coach-set', 'shared']);
    expect(goals.get('p2')).toEqual([]);
  });

  it('refuses to run without a team, so the filter cannot be left out', async () => {
    await expect(loadActiveGoalsForPlayers(['p1'], '')).rejects.toThrow(/coach team is required/);
  });
});
