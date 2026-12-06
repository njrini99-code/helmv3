/**
 * Show later (03 §7.2): how many countable rounds the player has posted since the answer, and whether the read is still held back.
 * One rule for the read page's notice (`clubhouse/data/coachhelm-corrections.ts`) and the Monday brief, so the two never disagree.
 * Pure.
 */
import { isCountableRound, type CountableRoundInput } from '@/lib/golf/round-countable';
import { SNOOZE_CHECKPOINTS } from './types';

/** A completed, non-test round as the checkpoint counter orders them (round_date desc, created_at desc), with what the countable rule reads. */
export interface SnoozeRoundRow extends CountableRoundInput {
  id: string;
  round_date: string | null;
  created_at: string | null;
}

/**
 * Countable rounds posted since a Show later answer, the way the lifecycle engine counts a checkpoint (`evaluateCheckpoint`): the
 * rounds that sort ahead of the answer's saved anchor (`checkpoint_round_id`, the newest completed round when it was given) in
 * round-date order, not the rounds created after it, so a round started before the answer and finished after still counts and a
 * back-dated round does not. `rounds` is the player's completed, non-test rounds, newest first. An answer saved with no anchor
 * (the player had no round then) counts every countable round. An anchor that is no longer in the list (deleted) falls back to
 * countable rounds created after the answer, so a hold never lasts forever.
 */
export function snoozeRoundsSince(anchorRoundId: string | null, answeredAt: string, rounds: readonly SnoozeRoundRow[]): number {
  const countable = (r: SnoozeRoundRow) => Boolean(r.round_date) && isCountableRound(r);
  if (!anchorRoundId) return rounds.filter(countable).length;
  const at = rounds.findIndex((r) => r.id === anchorRoundId);
  if (at < 0) return rounds.filter((r) => countable(r) && (r.created_at ?? '') > answeredAt).length;
  return rounds.slice(0, at).filter(countable).length;
}

/** True while fewer than {@link SNOOZE_CHECKPOINTS} rounds have been posted since the answer. */
export function isSnoozeHeld(roundsSince: number): boolean {
  return SNOOZE_CHECKPOINTS - Math.max(0, Math.floor(roundsSince)) > 0;
}
