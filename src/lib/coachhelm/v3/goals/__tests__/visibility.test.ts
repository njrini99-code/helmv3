import { describe, expect, it } from 'vitest';
import { goalsVisibleToCoach, isVisibleToCoach } from '../visibility';

const g = (id: string, over: Record<string, unknown>) => ({ id, team_id: 'team-1', creator_role: 'coach' as const, shared_with_coach: false, ...over });

describe('which goals a coach may see', () => {
  it('this team coach-set or shared goals only: not private ones, not another team\'s', () => {
    const goals = [
      g('coach-set', {}),
      g('shared', { creator_role: 'player', shared_with_coach: true }),
      g('private', { creator_role: 'player' }),
      g('other-team', { team_id: 'team-2' }),
      g('other-team-shared', { team_id: 'team-2', creator_role: 'player', shared_with_coach: true }),
      g('no-team', { team_id: null }),
    ];
    expect(goalsVisibleToCoach(goals, 'team-1').map((x) => x.id)).toEqual(['coach-set', 'shared']);
    expect(isVisibleToCoach(g('x', { team_id: null }), 'team-1')).toBe(false);
  });
});
