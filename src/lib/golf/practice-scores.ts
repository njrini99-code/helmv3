/**
 * Practice F5, scored drills (RULES.md section E, owner 2026-12-01: kept simple). A team drill may carry a score format: makes out of N,
 * or points. Results are practice only: they never feed round stats, strokes gained or anything recruiting-facing.
 * Pure: no React and no database, so the actions, loaders and screens share one set of rules.
 */
export type ScoreFormat = { type: 'makes'; attempts: number; best?: string } | { type: 'points'; best?: string };
export type ScoreFormatType = ScoreFormat['type'];

/** A scored drill in a plan's live version, by block (from `golf_practice_plan_scored_drills`). */
export interface ScoredDrill {
  blockId: string;
  drillId: string;
  name: string;
  format: ScoreFormat;
  /** The drill's per-outcome points ("Holed: 3"), offered as quick adds when the format is points. */
  outcomes: Array<{ label: string; points: number }>;
}

/** One recorded result, as a coach or the player themselves may read it. */
export interface DrillResult {
  id: string;
  planId: string;
  blockId: string;
  drillId: string;
  playerId: string;
  format: ScoreFormatType;
  value: number;
  attempts: number | null;
  enteredAt: string;
}

export const MAX_ATTEMPTS = 100;
export const POINTS_LIMIT = 1000;
export const BEST_MAX = 60;

/** A stored format, or null for unscored or anything that isn't one (the database's check is the same shape). */
export function parseScoreFormat(json: unknown): ScoreFormat | null {
  if (!json || typeof json !== 'object' || Array.isArray(json)) return null;
  const f = json as Record<string, unknown>;
  const best = typeof f.best === 'string' && f.best.trim() ? { best: f.best.trim().slice(0, BEST_MAX) } : {};
  if (f.type === 'makes' && Number.isInteger(f.attempts) && (f.attempts as number) >= 1 && (f.attempts as number) <= MAX_ATTEMPTS) return { type: 'makes', attempts: f.attempts as number, ...best };
  if (f.type === 'points') return { type: 'points', ...best };
  return null;
}

/** What is wrong with a format a coach set, in the words the editor shows; null when it is fine. */
export function checkScoreFormat(f: ScoreFormat): string | null {
  if (f.type === 'makes' && (!Number.isInteger(f.attempts) || f.attempts < 1 || f.attempts > MAX_ATTEMPTS)) return `Attempts are 1 to ${MAX_ATTEMPTS}.`;
  if (f.best !== undefined && f.best.trim().length > BEST_MAX) return `Keep the best note to ${BEST_MAX} characters.`;
  return null;
}

/** The format as stored: a blank best note is left off. */
export function toStoredFormat(f: ScoreFormat): ScoreFormat {
  const best = f.best?.trim();
  return f.type === 'makes' ? { type: 'makes', attempts: f.attempts, ...(best ? { best } : {}) } : { type: 'points', ...(best ? { best } : {}) };
}

/** What is wrong with a score for a format; null when it can be saved. */
export function checkScore(f: ScoreFormat, value: number): string | null {
  if (!Number.isInteger(value)) return 'Enter a whole number.';
  if (f.type === 'makes' && (value < 0 || value > f.attempts)) return `Makes are 0 to ${f.attempts}.`;
  if (f.type === 'points' && Math.abs(value) > POINTS_LIMIT) return `Points are ${-POINTS_LIMIT} to ${POINTS_LIMIT}.`;
  return null;
}

/** A score held inside its format's range, for the − and + keys. */
export function clampScore(f: ScoreFormat, value: number): number {
  const lo = f.type === 'makes' ? 0 : -POINTS_LIMIT;
  const hi = f.type === 'makes' ? f.attempts : POINTS_LIMIT;
  return Math.min(hi, Math.max(lo, Math.round(value)));
}

/** "Makes out of 10" or "Points". */
export const formatWords = (f: ScoreFormat): string => (f.type === 'makes' ? `Makes out of ${f.attempts}` : 'Points');

/** A result in a few characters: "7/10", "18 pts", "1 pt". */
export function scoreText(r: Pick<DrillResult, 'format' | 'value' | 'attempts'>): string {
  if (r.format === 'makes') return `${r.value}/${r.attempts ?? '?'}`;
  return `${r.value} ${Math.abs(r.value) === 1 ? 'pt' : 'pts'}`;
}

/** The database's refusals (`golf_practice_drill_result_record`), in the words a coach or player reads. */
export function scoreErrorOf(message: string | undefined): string {
  const m = message ?? '';
  if (m.includes('practice_score_value')) return 'That score is outside the drill’s range.';
  if (m.includes('practice_score_coach_entered')) return 'Your coach already entered this score.';
  if (m.includes('practice_score_player_not_on_team')) return 'That player isn’t on the team.';
  if (m.includes('practice_score_forbidden')) return 'You can only enter your own score.';
  if (m.includes('practice_score_unavailable')) return 'This drill can’t take a score now.';
  return 'Couldn’t save the score.';
}
