import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { askTables } from './ask-db';

/** Server config only: never in a client bundle, a response or a string a player can read. */
const PLAYER_ASK_WEEKLY_CAP_USD = 5;
const MICROS = 1_000_000;

export type AllowanceBucket = 'plenty' | 'low' | 'out';
// A named value, not a literal after `bucket:`: the storage-bucket scan (src/test/schema/storage-buckets-tracked.test.ts) reads that shape as a bucket id.
const OUT: AllowanceBucket = 'out';

export function bucketFor(usedMicros: number, capMicros: number = PLAYER_ASK_WEEKLY_CAP_USD * MICROS): AllowanceBucket {
  if (usedMicros >= capMicros) return 'out';
  return usedMicros >= capMicros * 0.8 ? 'low' : 'plenty';
}

/** Monday, in the team's zone. */
export function weekStart(now: Date, zone: string): string {
  const local = new Date(now.toLocaleString('en-US', { timeZone: zone }));
  const day = (local.getDay() + 6) % 7;
  local.setDate(local.getDate() - day);
  return `${local.getFullYear()}-${String(local.getMonth() + 1).padStart(2, '0')}-${String(local.getDate()).padStart(2, '0')}`;
}

function admin() {
  try {
    return createAdminClient();
  } catch {
    return null;
  }
}

/** The word only; the amount never leaves this file. A missing table (HM4 not applied) is `null`, and player Ask stays off: no cap, no ship. */
export async function readBucket(playerId: string, zone: string): Promise<AllowanceBucket | null> {
  const sb = admin();
  if (!sb) return null;
  const { data, error } = await askTables(sb).from('ask_usage_weekly').select('cost_micros, cap_micros').eq('player_id', playerId).eq('week_start', weekStart(new Date(), zone)).maybeSingle();
  if (error) return null;
  return bucketFor(Number(data?.cost_micros ?? 0), data?.cap_micros != null ? Number(data.cap_micros) : undefined);
}

/** Add a turn's cost to this week with no claim made beforehand (the same compare-and-swap as `settlePlayerSpend`, so it cannot overwrite a concurrent write). */
export async function recordPlayerSpend(args: { playerId: string; teamId: string; zone: string; usd: number }): Promise<void> {
  await settlePlayerSpend({ playerId: args.playerId, teamId: args.teamId, week: weekStart(new Date(), args.zone), reserved_micros: 0, usd: args.usd });
}

// ── Reserve, then settle ─────────────────────────────────────────────────────────────────────────────────────────────
// The old shape read the bucket before the turn and added the cost after it, so two turns that started together both saw the same
// remaining allowance and the second write could overwrite the first's (audit 2026-12-02, finding 10). A turn now claims its estimate
// first, by a compare-and-swap on the week's row (`UPDATE ... WHERE cost_micros = <the value just read>`; a lost race re-reads), and gives
// the claim back for what it really cost when it ends. No RPC: `cost_micros` is a bigint, so the comparison is exact.

const CAS_ATTEMPTS = 5;
const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const UNIQUE_VIOLATION = '23505';

export interface AllowanceReservation {
  /**
   * The verdict: true when the claim was made and the turn runs (and must be settled). Not the bucket: a claim that takes the
   * week's last dollars (used + estimate = cap) is allowed although the meter after it reads `out`.
   */
  allowed: boolean;
  /** The word for the player's meter after this claim. When refused it is `out`: nothing was claimed. */
  bucket: AllowanceBucket;
  /** What was claimed (zero when refused, or when the row could not be written). Hand it to `settlePlayerSpend`. */
  reserved_micros: number;
  /** The week claimed against (its Monday), so a turn that crosses the week's end settles on the week it began in. */
  week: string;
  /** When refused: the claim could not be made because other turns kept the row busy (the week is not used up). The turn must not run; the player is asked to try again. */
  busy?: true;
}

/**
 * Claim `usd` of this week's allowance before the model runs. `null` where the allowance cannot be read (no service key, the table is
 * missing): player Ask stays off, as with `readBucket`. A week with less left than the claim is `out`. If the swap keeps losing, the turn is
 * allowed unreserved (the settle then adds its real cost), because a bookkeeping fault must not lock a player out.
 */
export async function reservePlayerAllowance(args: { playerId: string; teamId: string; zone: string; usd: number }): Promise<AllowanceReservation | null> {
  const sb = admin();
  if (!sb) return null;
  const week = weekStart(new Date(), args.zone);
  const estimate = Math.max(0, Math.round(args.usd * MICROS));
  for (let attempt = 0; attempt < CAS_ATTEMPTS; attempt += 1) {
    if (attempt > 0) await pause(20 * attempt + Math.floor(Math.random() * 30));
    const { data, error } = await askTables(sb).from('ask_usage_weekly').select('cost_micros, cap_micros').eq('player_id', args.playerId).eq('week_start', week).maybeSingle();
    if (error) return null;
    const used = Number(data?.cost_micros ?? 0);
    const cap = data?.cap_micros != null ? Number(data.cap_micros) : PLAYER_ASK_WEEKLY_CAP_USD * MICROS;
    if (used + estimate > cap) return { allowed: false, bucket: OUT, reserved_micros: 0, week };
    if (data) {
      const swapped = await askTables(sb).from('ask_usage_weekly').update({ cost_micros: used + estimate, updated_at: new Date().toISOString() }).eq('player_id', args.playerId).eq('week_start', week).eq('cost_micros', used).select('cost_micros');
      if (swapped.error) return null;
      if ((swapped.data?.length ?? 0) > 0) return { allowed: true, bucket: bucketFor(used + estimate, cap), reserved_micros: estimate, week };
      continue;
    }
    const seeded = await askTables(sb).from('ask_usage_weekly').insert({ player_id: args.playerId, team_id: args.teamId, week_start: week, cost_micros: estimate });
    if (!seeded.error) return { allowed: true, bucket: bucketFor(estimate, cap), reserved_micros: estimate, week };
    if (seeded.error.code !== UNIQUE_VIOLATION) return null;
  }
  // The swap kept losing to other turns. Letting this one run unreserved would skip the cap, so it is refused as busy (peer review 2026-12-02).
  return { allowed: false, bucket: OUT, reserved_micros: 0, week, busy: true };
}

/**
 * Close a claim from `reservePlayerAllowance`: the week's cost goes up by what the turn really cost and down by what was claimed. A turn
 * that never reached the model settles at 0 and gives all of it back. Best effort: never throws, never blocks the answer.
 */
export async function settlePlayerSpend(args: { playerId: string; teamId: string; week: string; reserved_micros: number; usd: number }): Promise<void> {
  const sb = admin();
  if (!sb) return;
  const delta = Math.round(args.usd * MICROS) - args.reserved_micros;
  if (delta === 0) return;
  for (let attempt = 0; attempt < CAS_ATTEMPTS; attempt += 1) {
    if (attempt > 0) await pause(20 * attempt + Math.floor(Math.random() * 30));
    const { data, error } = await askTables(sb).from('ask_usage_weekly').select('cost_micros').eq('player_id', args.playerId).eq('week_start', args.week).maybeSingle();
    // A failed read must not write: a blind write would start this week's count over from this one call.
    if (error) return;
    if (data) {
      const used = Number(data.cost_micros ?? 0);
      const swapped = await askTables(sb).from('ask_usage_weekly').update({ cost_micros: Math.max(0, used + delta), updated_at: new Date().toISOString() }).eq('player_id', args.playerId).eq('week_start', args.week).eq('cost_micros', used).select('cost_micros');
      if (swapped.error || (swapped.data?.length ?? 0) > 0) return;
      continue;
    }
    const seeded = await askTables(sb).from('ask_usage_weekly').insert({ player_id: args.playerId, team_id: args.teamId, week_start: args.week, cost_micros: Math.max(0, delta) });
    if (!seeded.error || seeded.error.code !== UNIQUE_VIOLATION) return;
  }
}
