import { describe, expect, it, vi } from 'vitest';

const calls = vi.hoisted(() => ({ log: [] as Array<[string, ...unknown[]]> }));
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => {
    const q: Record<string, unknown> = {};
    for (const m of ['select', 'in', 'eq', 'or']) q[m] = (...a: unknown[]) => (calls.log.push([m, ...a]), q);
    q.order = async () => ({ data: [{ id: 'g1', player_id: 'p1', state: 'active' }], error: null });
    return { from: () => q };
  },
}));

import { loadActiveGoalsForPlayers } from '../loader';

describe('loadActiveGoalsForPlayers: the coach’s view (audit sweep 2026-12-02)', () => {
  it('holds a coach to this team’s goals that a coach set or the player shared', async () => {
    calls.log = [];
    const goals = await loadActiveGoalsForPlayers(['p1'], 'team-1');
    expect(goals.get('p1')).toHaveLength(1);
    expect(calls.log).toContainEqual(['eq', 'team_id', 'team-1']);
    expect(calls.log).toContainEqual(['or', 'creator_role.eq.coach,shared_with_coach.eq.true']);
  });

  it('without a coach’s team it is unchanged: every active goal', async () => {
    calls.log = [];
    await loadActiveGoalsForPlayers(['p1']);
    expect(calls.log.some(([m]) => m === 'or')).toBe(false);
    expect(calls.log.some(([m, col]) => m === 'eq' && col === 'team_id')).toBe(false);
  });
});
