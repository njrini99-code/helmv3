/**
 * Evidence revision key for maturation confirmations (`lifecycle-policy.ts`).
 *
 * Slice 0b key: a new revision is a new newest round in the window, or a
 * window that moved — `r:${newest_round_id}|${window_start}`. The `r:` prefix
 * keeps it apart from the legacy key space, so a row keyed the old way counts
 * at most one fresh confirmation, never a collision.
 *
 * Legacy key, for rows without a stamped `newest_round_id` (v2 miners,
 * unstamped v3 rows): `${sample_n}|${window_end}`. With `window_end` empty on
 * a third of v3 reads it collapses to `sample_n`, which is why stamped reads
 * no longer use it.
 */
import type { InsightEvidence } from './types';

/** Pure: the key upsert persists for one evidence object. */
export function revisionKeyFor(
  evidence: Pick<InsightEvidence, 'sample_n' | 'window_start' | 'window_end' | 'newest_round_id'>,
): string {
  if (typeof evidence.newest_round_id === 'string' && evidence.newest_round_id) {
    return `r:${evidence.newest_round_id}|${evidence.window_start ?? ''}`;
  }
  return `${evidence.sample_n}|${evidence.window_end}`;
}

/** Freshness stamp fields `carryForwardStamp` keeps across an unstamped write. */
const STAMP_FIELDS = ['newest_round_id', 'scanned_through_round_id', 'rounds_n', 'sample_unit'] as const;

/**
 * Pure: when an incoming write carries no freshness stamp (its round load
 * failed) but the row it replaces had one, keep the previous stamp fields, so
 * a transient error never unstamps a read (which would also flip its
 * revision key back to the legacy one). A stamped write is returned as is.
 */
export function carryForwardStamp(
  previous: Partial<InsightEvidence> | null | undefined,
  next: InsightEvidence,
): InsightEvidence {
  if (next.newest_round_id || !previous?.newest_round_id) return next;
  const kept: Partial<InsightEvidence> = {};
  for (const field of STAMP_FIELDS) {
    if (previous[field] !== undefined && next[field] === undefined) {
      (kept as Record<string, unknown>)[field] = previous[field];
    }
  }
  return { ...next, ...kept };
}
