/**
 * Which goals a coach may see. The goals loaders read with the service key, so visibility is decided here, in code: this team's goals that
 * a coach set or the player shared with their coach (the same rule as the policy `goals_coach_view`, and as the Deep dive). A player's
 * private goal, or a goal from another team, is never a coach's. Pure.
 */
import type { Goal } from './types';

export function isVisibleToCoach(goal: Pick<Goal, 'team_id' | 'creator_role' | 'shared_with_coach'>, coachTeamId: string): boolean {
  return goal.team_id === coachTeamId && (goal.creator_role === 'coach' || goal.shared_with_coach === true);
}

export function goalsVisibleToCoach<T extends Pick<Goal, 'team_id' | 'creator_role' | 'shared_with_coach'>>(goals: readonly T[], coachTeamId: string): T[] {
  return goals.filter((g) => isVisibleToCoach(g, coachTeamId));
}
