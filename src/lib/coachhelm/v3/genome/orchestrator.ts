/**
 * v3 Player Genome — orchestrator (W33-pt1).
 *
 * Loads one player's context, runs every registered dimension over it,
 * and upserts the resulting vector. Designed to be called nightly from
 * a cron route (W33-pt2) or one-off via an API endpoint.
 *
 * Idempotent: re-running over the same data yields the same vector
 * (modulo computed_at). Failure-isolated per-dimension: a thrown
 * exception in one dim records {value:null, confidence:null} for that
 * key and continues — never poisons the rest of the vector.
 */

import { createAdminClient } from '@/lib/supabase/admin';
import { fromUntyped } from '@/lib/supabase/untyped';
import { fetchAllRowsResult } from '@/lib/supabase/fetch-all-rows';
import { logServerError } from '@/lib/server-error-logger';
import { GENOME_DIMENSIONS } from './registry';
import { isCountableRound } from '@/lib/golf/round-countable';
import { GENOME_WINDOW_DAYS } from './types';
import type {
  DimensionResult,
  GenomeContext,
  GenomeHoleScore,
  GenomeRound,
  GenomeShot,
  GenomeVector,
} from './types';
import type { Json } from '@/lib/types/database';
import { describeError } from '@/lib/utils/describe-error';

/**
 * Exported because the nightly cron must pre-filter candidates on the SAME
 * window this orchestrator computes over. If the two drift, the cron either
 * queues players it will then skip (which starved the job for six weeks —
 * see `select-refresh-chunk.ts`) or silently declines to refresh players it
 * could have. One constant, one meaning.
 */
// Defined in ./types so a client component can name the window without
// importing this module (which pulls in the service-role admin client).
// Re-exported under the original name so existing callers are unchanged.
export const WINDOW_DAYS = GENOME_WINDOW_DAYS;

/**
 * Why a null dimension is null — stored on the persisted vector so the slot is
 * explicitly LABELLED rather than a bare null the UI has to guess at (P2-21
 * "Label unavailable dimensions explicitly").
 */
const UNAVAILABLE_LABEL = 'Needs more rounds';

export interface ComputeResult {
  player_id: string;
  dimensions_computed: number;
  dimensions_null: number;
  rounds_basis: number;
  errors: number;
  /** Whether a vector was actually written. False when skipped (see below). */
  persisted: boolean;
  /**
   * Why the upsert was skipped, if it was. Distinguishes the two guarded cases
   * (P2-21): a zero-valid-dimension profile (would be an all-null vector) and a
   * source-load failure (must NOT clobber the last good vector).
   */
  skipped_reason: 'none' | 'no_valid_dimensions' | 'source_failure';
}

export async function computeGenomeForPlayer(player_id: string): Promise<ComputeResult> {
  const supabase = createAdminClient();
  const result: ComputeResult = {
    player_id,
    dimensions_computed: 0,
    dimensions_null: 0,
    rounds_basis: 0,
    errors: 0,
    persisted: false,
    skipped_reason: 'none',
  };

  // --- Load context ---
  const since = new Date(Date.now() - WINDOW_DAYS * 86400_000).toISOString().slice(0, 10);
  const { data: rounds, error: roundsErr } = await supabase
    .from('golf_rounds')
    .select('id, round_date, round_type, total_score, score_to_par, holes_played, front_nine, back_nine, total_putts')
    .eq('player_id', player_id)
    .eq('is_test', false)
    .eq('status', 'completed')
    .gte('round_date', since);

  // SOURCE FAILURE (rounds load) — never overwrite the last good vector with a
  // vector computed from a partial/empty context. Abort before any upsert.
  if (roundsErr) {
    await logServerError(
      `genome: rounds load failed for ${player_id}: ${roundsErr.message}`,
      { action: 'v3.genome.compute' },
    );
    result.errors += 1;
    result.skipped_reason = 'source_failure';
    return result;
  }

  // Countable rounds only (src/lib/golf/round-countable.ts), like every other
  // player number. Unfiltered, the 37-stroke Sep 17 round (−35) and two
  // hole-less QA qualifiers filled scoring_trend's 30-day window and pinned it
  // at the −2.00 clamp ("Improving") for a player with no real round in 54 days.
  const countable = (rounds ?? []).filter((r) => isCountableRound(r));
  const roundIds = countable.map((r) => r.id);
  const roundMetadata: GenomeRound[] = countable.map((r) => ({
    id: r.id,
    round_date: r.round_date,
    round_type: r.round_type,
    total_score: r.total_score,
    score_to_par: r.score_to_par,
    holes_played: r.holes_played,
  }));
  result.rounds_basis = roundIds.length;

  let hole_scores: GenomeHoleScore[] = [];
  let shots: GenomeShot[] = [];

  if (roundIds.length > 0) {
    const [{ data: holes, error: holesErr }, { data: shotRows, error: shotsErr }] = await Promise.all([
      fetchAllRowsResult((from, to) => supabase
        .from('golf_holes')
        // `gir` feeds scrambling_rate, which is an OUTCOME stat (missed the
        // green, still made par) — not a proximity proxy. Without it the
        // dimension had to guess from short-game shot leaves and read 19-30
        // points high against the Stats surface for the same player.
        // `sand_save` too: a greenside-bunker visit is a scramble chance and a
        // sand save a scramble (holeScramble, the cache's rule).
        .select('round_id, hole_number, par, score, gir, sand_save')
        .in('round_id', roundIds)
        .not('score', 'is', null)
        .order('id', { ascending: true })
        .range(from, to)), // paginate past PostgREST 1000-row cap
      fetchAllRowsResult<GenomeShot>((from, to) => fromUntyped(supabase, 'golf_shots')
        .select(
          'round_id, hole_number, shot_type, club_type, lie_before, lie_after, distance_to_hole_before, distance_to_hole_after, distance_unit_after, miss_direction, is_penalty',
        )
        .in('round_id', roundIds)
        .order('id', { ascending: true })
        .range(from, to) as unknown as PromiseLike<{ data: GenomeShot[] | null; error: { message: string } | null }>),
    ]);

    // SOURCE FAILURE (hole/shot load) — same rule: a half-loaded context would
    // make valid dims compute from missing data, so abort before the upsert and
    // leave the last good vector intact (P2-21).
    if (holesErr || shotsErr) {
      await logServerError(
        `genome: detail load failed for ${player_id}: ${holesErr?.message ?? shotsErr?.message ?? 'unknown'}`,
        { action: 'v3.genome.compute' },
      );
      result.errors += 1;
      result.skipped_reason = 'source_failure';
      return result;
    }

    hole_scores = (holes ?? [])
      .filter((h): h is { round_id: string; hole_number: number; par: number; score: number; gir: boolean | null; sand_save: boolean | null } =>
        h.score !== null && typeof h.par === 'number',
      )
      .map((h) => ({
        round_id: h.round_id,
        hole_number: h.hole_number,
        par: h.par,
        score: h.score,
        // Passed through as-is, null included: `scrambling_rate` treats a null
        // as "cannot classify" and skips the hole rather than counting it as a
        // missed green.
        gir: h.gir ?? null,
        sand_save: h.sand_save ?? null,
      }));
    shots = shotRows ?? [];
  }

  const ctx: GenomeContext = {
    player_id,
    recent_rounds_count: roundIds.length,
    rounds: roundMetadata,
    hole_scores,
    shots,
  };

  // --- Run each dimension; collect into vector ---
  const vector: GenomeVector = {};
  for (const dim of GENOME_DIMENSIONS) {
    let res: DimensionResult;
    try {
      // Each dimension owns its data floor inside compute(); an explicit
      // min_rounds is only an extra gate. The old blanket default of 8
      // blanked 35 of 57 active players (median 6 countable rounds) whose
      // dimensions' own floors were met (audit row 18).
      const min = dim.min_rounds ?? 1;
      if (roundIds.length < min) {
        res = { value: null, confidence: null };
      } else {
        res = dim.compute(ctx);
      }
    } catch (err) {
      await logServerError(
        `genome: ${dim.id} threw for ${player_id}: ${describeError(err)}`,
        { action: 'v3.genome.compute' },
      );
      result.errors += 1;
      res = { value: null, confidence: null };
    }
    if (res.value === null) {
      // Label the empty slot explicitly so the stored vector self-documents why
      // the dimension is unavailable, instead of a bare null (P2-21).
      vector[dim.id] = { ...res, label: res.label ?? UNAVAILABLE_LABEL };
      result.dimensions_null += 1;
    } else {
      vector[dim.id] = res;
      result.dimensions_computed += 1;
    }
  }

  // NO VALID DIMENSIONS — every dimension refused. `result.skipped_reason`
  // stays the honest label for this outcome regardless of what happens next.
  const hasValidDimension = result.dimensions_computed > 0;
  if (!hasValidDimension) {
    result.skipped_reason = 'no_valid_dimensions';
  }

  // --- Upsert ---
  //
  // Written UNCONDITIONALLY now, even in the no-valid-dimension case (#1503).
  // This is NOT the all-null vector P2-21 forbids reappearing: every slot in
  // `vector` is already labeled `{value: null, confidence: null, label:
  // 'Needs more rounds'}` by the loop above — the same honest-empty shape
  // P2-21 already requires for one missing dimension, just persisted instead
  // of discarded for all of them.
  //
  // The reason to persist it: `computed_at` is the ONLY signal
  // `selectGenomeRefreshChunk` has for "never computed", and writing nothing
  // left a structurally-uncomputable-but-eligible player (enough rounds to
  // pass the cron's "has ≥1 round" pre-filter, but not the RIGHT rounds for
  // any single dimension — e.g. 6 tournament rounds with no sand shots) sorted
  // to the front of the queue again the next night, and the night after that.
  // Measured in production 2026-08-18: 7 of every 25 nightly slots burned
  // permanently on players who could never clear this branch.
  //
  // `result.persisted` stays tied to `hasValidDimension`, NOT to whether this
  // upsert ran — a refusal marker is not a genome, and no caller (the
  // compute-now button in particular) should read one as "your genome is
  // ready". loadGenome/loadGenomes (loader.ts) additionally treat a stored
  // vector with zero non-null dimensions as still-uncomputed for any
  // coach/player-facing read, so this marker never surfaces as a genome — it
  // only stops the nightly selector from re-queuing a player who cannot
  // produce one.
  const { error: upsertErr } = await supabase
    .from('golf_player_genome')
    .upsert(
      {
        player_id,
        vector: vector as unknown as NonNullable<Json>,
        rounds_basis: roundIds.length,
        computed_at: new Date().toISOString(),
      },
      { onConflict: 'player_id' },
    );
  if (upsertErr) {
    await logServerError(`genome upsert failed for ${player_id}: ${upsertErr.message}`, {
      action: 'v3.genome.upsert',
    });
    result.errors += 1;
    return result;
  }

  result.persisted = hasValidDimension;
  return result;
}
