import type { DrillKind, PlanArea } from './model';

/** What a GolfHelm library drill's category means in the bank's terms, so a rotation colours by what the drill is. */
export const LIBRARY_DRILL_KINDS: Record<string, { area: PlanArea; kind: DrillKind }> = {
  putting: { area: 'putting', kind: 'skill' },
  short_game: { area: 'short_game', kind: 'skill' },
  approach: { area: 'approach', kind: 'skill' },
  tee: { area: 'tee', kind: 'skill' },
  course_management: { area: 'course', kind: 'random' },
  scoring: { area: 'course', kind: 'random' },
  pressure: { area: 'mental', kind: 'pressure' },
};

/** A library drill with no length, copied to the team's bank: a usual turn. */
export const COPIED_DRILL_DEFAULT_MIN = 15;

/**
 * What a GolfHelm library drill becomes in a team's bank: its area and kind from its category, as the bank shows it (an unknown
 * category stays a Short game skill drill), and its minutes inside golf_team_drills' 1 to 180, a missing length getting a usual turn.
 */
export function libraryDrillCopy(src: { title: string; category: string | null; duration_min: number | null; description: string | null }): { name: string; area: PlanArea; kind: DrillKind; minutes: number; setup: string } {
  const m = src.category ? LIBRARY_DRILL_KINDS[src.category] : undefined;
  const raw = src.duration_min != null && Number.isFinite(src.duration_min) && src.duration_min > 0 ? Math.round(src.duration_min) : COPIED_DRILL_DEFAULT_MIN;
  return { name: src.title.trim().slice(0, 80), area: m?.area ?? 'short_game', kind: m?.kind ?? 'skill', minutes: Math.min(180, Math.max(1, raw)), setup: src.description ?? '' };
}
