'use server';

/**
 * ============================================================================
 * CoachHelm · Causal relationships — dedupe-aware READ action
 * ----------------------------------------------------------------------------
 * The `golf_causal_relationships` table holds GENUINE causal-engine output (real
 * Pearson / temporal / dose-response analysis over real rounds — "why your
 * scores move"). It was NEVER read back into any browsing UI, and a save-path
 * bug (fresh `crypto.randomUUID()` on every run + `upsert(onConflict:'id')`)
 * APPENDED a duplicate row per per-round review — 3,118 physical rows for only
 * ~33 distinct logical relationships (one gir→scoring relationship 1,831×).
 *
 * This action surfaces the table for the player + coach browsing panels, with a
 * MANDATORY JS dedupe by natural key so the same relationship is never shown
 * more than once. Supabase JS has no DISTINCT ON, so we dedupe in JS (no raw
 * SQL / RPC / migration). The natural key here MUST match the engine's
 * select-then-update key in
 * `src/lib/coachhelm/core/mining/causal-engine.ts#saveRelationships`:
 *
 *     `${player_id}|${cause}|${effect}|${relationship_type}`
 *
 * HONEST CORRELATION (owner decision 2026-09-28, deep audit rows 33/34 and
 * defect 3): the rows are signed CORRELATIONS, not causes. By default this
 * action returns only rows that (a) carry the engine's `correlation_v1`
 * evidence and still pass `correlation-gate.ts` (n >= 15, BH q < 0.05,
 * |r| >= 0.3, not score arithmetic), (b) were re-confirmed by the engine
 * (`updated_at`) within MAX_ROW_AGE_DAYS, and (c) belong to a player with a
 * completed non-test round within ACTIVE_PLAYER_WINDOW_DAYS. A dormant
 * player's rows are never re-run, so without (b) and (c) they stayed live
 * forever (144 of 240 active rows on 2026-09-28). `includeInactive` is the
 * history view and skips all three.
 *
 * Scope facts (verified): rows are keyed by `player_id` only — the `team_id`
 * column is NULL on every row, so team scope is resolved via `golf_team_members`
 * (active) → fetch per player, NOT a `team_id` filter. `confounders` is always
 * `[]` (the panel renders no confounders affordance).
 * ========================================================================== */

import { createClient } from '@/lib/supabase/server';
import {
  verifyPlayerAccess,
  verifyTeamAccess,
} from '@/lib/auth/verify-player-access';
import { logServerError } from '@/lib/server-error-logger';
import { withAdminObserved } from '@/lib/admin/observed-action';
import {
  ACTIVE_PLAYER_WINDOW_DAYS,
  MAX_ROW_AGE_DAYS,
  isScoreArithmetic,
  passesCorrelationGate,
  readCorrelationEvidence,
} from '@/lib/coachhelm/v3/causality/correlation-gate';

/** One de-duplicated causal relationship row for the browsing panels. */
export interface CausalRelationshipRow {
  id: string;
  player_id: string;
  cause: string;
  cause_metric: string | null;
  effect: string;
  effect_metric: string | null;
  relationship_type: string;
  strength: number;
  confidence: number;
  mechanism: string;
  dose_response: boolean;
  intervention_potential: number;
  created_at: string | null;
  /**
   * When the engine LAST re-confirmed this relationship. `created_at` is frozen
   * at first detection — `saveRelationships` updates an existing row in place
   * and only inserts a genuinely new one — so `updated_at` is the only honest
   * freshness signal. Measured 2026-08-16: 5,518 of 5,641 production rows have
   * `updated_at > created_at`.
   */
  updated_at: string | null;
  /**
   * SIGNED same-round Pearson r from the engine's evidence (positive: the two
   * rise and fall together; negative: one rises as the other falls). Null only
   * on the includeInactive history view for rows written before the gate.
   */
  correlation: number | null;
  /** Rounds the correlation was computed over. */
  sample_n: number | null;
  /** Two-sided t-test p-value, and the Benjamini-Hochberg q across the player's hypotheses. */
  p_value: number | null;
  q_value: number | null;
}

/** The raw row shape we select from `golf_causal_relationships`. */
interface RawCausalRow {
  id: string;
  player_id: string;
  cause: string | null;
  cause_metric: string | null;
  effect: string | null;
  effect_metric: string | null;
  relationship_type: string | null;
  strength: number | null;
  confidence: number | null;
  mechanism: string | null;
  dose_response: boolean | null;
  intervention_potential: number | null;
  created_at: string | null;
  updated_at: string | null;
  evidence: unknown;
}

const SELECT_COLUMNS =
  'id, player_id, cause, cause_metric, effect, effect_metric, relationship_type, strength, confidence, mechanism, dose_response, intervention_potential, created_at, updated_at, evidence';

/**
 * Cap the per-player fetch so a 2,033-row player doesn't over-fetch. We order
 * newest-first and keep the FIRST row per natural key, so the cap still captures
 * every distinct logical relationship in practice (there are only ~4 causes × 1
 * effect × 2 relationship types).
 */
/**
 * PostgREST hard-caps every response at 1000 rows, so a larger literal here
 * would be a number that lies — 2500 returned 1000. Measured 2026-07-31: the
 * worst player has 130 active relationships and no player exceeds the cap, so
 * this bound has never bitten. If it ever could, the fix is pagination
 * (fetchAllRowsResult) rather than a bigger number, because this query is built
 * incrementally and `.limit()` cannot raise the ceiling.
 */
const FETCH_LIMIT = 1000;

/** Natural-key dedupe key — kept consistent with the engine save path. */
function naturalKey(row: RawCausalRow): string {
  return `${row.player_id}|${row.cause ?? ''}|${row.effect ?? ''}|${row.relationship_type ?? ''}`;
}

/**
 * Dedupe a newest-first list of raw rows by natural key, keeping the FIRST
 * (newest) per key, normalize to `CausalRelationshipRow`, and sort by
 * `confidence * intervention_potential DESC` (the most actionable first).
 */
function dedupeAndRank(rows: RawCausalRow[]): CausalRelationshipRow[] {
  const seen = new Set<string>();
  const out: CausalRelationshipRow[] = [];

  for (const row of rows) {
    // Skip rows missing the identity fields that make a relationship meaningful.
    if (!row.cause || !row.effect || !row.relationship_type) continue;
    const key = naturalKey(row);
    if (seen.has(key)) continue;
    seen.add(key);
    const ev = readCorrelationEvidence(row.evidence);
    out.push({
      id: row.id,
      player_id: row.player_id,
      cause: row.cause,
      cause_metric: row.cause_metric,
      effect: row.effect,
      effect_metric: row.effect_metric,
      relationship_type: row.relationship_type,
      strength: row.strength ?? 0,
      confidence: row.confidence ?? 0,
      mechanism: row.mechanism ?? '',
      dose_response: Boolean(row.dose_response),
      intervention_potential: row.intervention_potential ?? 0,
      created_at: row.created_at,
      updated_at: row.updated_at,
      correlation: ev?.correlation ?? null,
      sample_n: ev?.sampleN ?? null,
      p_value: ev?.pValue ?? null,
      q_value: ev?.qValue ?? null,
    });
  }

  // Most actionable first: confidence × intervention potential, descending.
  out.sort(
    (a, b) =>
      b.confidence * b.intervention_potential -
      a.confidence * a.intervention_potential,
  );

  return out;
}

function daysAgoIso(days: number, now: Date = new Date()): string {
  return new Date(now.getTime() - days * 86_400_000).toISOString();
}

/**
 * Does this row still pass the honest-correlation gate, and is it fresh?
 * Rows without `correlation_v1` evidence were never tested this way.
 */
function passesReadGate(row: RawCausalRow, rowCutoffIso: string): boolean {
  if (isScoreArithmetic(row.cause_metric, row.effect_metric)) return false;
  const ev = readCorrelationEvidence(row.evidence);
  if (!ev) return false;
  if (!passesCorrelationGate({ r: ev.correlation, n: ev.sampleN, q: ev.qValue })) return false;
  if (!row.updated_at || row.updated_at < rowCutoffIso) return false;
  return true;
}

/**
 * True when the player has a completed, non-test round inside
 * ACTIVE_PLAYER_WINDOW_DAYS. Fails closed (false) on a read error: hiding a
 * card is the honest failure, showing a dormant one is not.
 */
async function playerHasRecentRound(
  supabase: Awaited<ReturnType<typeof createClient>>,
  playerId: string,
): Promise<boolean> {
  const { data, error } = await supabase
    .from('golf_rounds')
    .select('id')
    .eq('player_id', playerId)
    .eq('status', 'completed')
    .eq('is_test', false)
    .gte('round_date', daysAgoIso(ACTIVE_PLAYER_WINDOW_DAYS).slice(0, 10))
    .limit(1);
  if (error) {
    await logServerError(
      `causal-relationships recent-round check failed: ${error.message ?? String(error)}`,
      { action: 'causal-relationships.playerHasRecentRound', playerId },
    );
    return false;
  }
  return (data ?? []).length > 0;
}

/** Applies the default (non-history) read gates to one player's raw rows. */
async function applyReadGates(
  supabase: Awaited<ReturnType<typeof createClient>>,
  playerId: string,
  rows: RawCausalRow[],
): Promise<RawCausalRow[]> {
  const rowCutoffIso = daysAgoIso(MAX_ROW_AGE_DAYS);
  const passing = rows.filter((r) => passesReadGate(r, rowCutoffIso));
  if (passing.length === 0) return [];
  return (await playerHasRecentRound(supabase, playerId)) ? passing : [];
}

/**
 * Fetch (newest-first, capped) + dedupe one player's causal relationships.
 * Assumes the caller has already authorized access to `playerId`.
 */
async function fetchPlayerRowsDeduped(
  supabase: Awaited<ReturnType<typeof createClient>>,
  playerId: string,
  includeInactive = false,
): Promise<CausalRelationshipRow[]> {
  // Table is not in the generated types yet.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let query = (supabase.from('golf_causal_relationships' as any) as any)
    .select(SELECT_COLUMNS)
    .eq('player_id', playerId);

  // Default to ACTIVE rows only. A relationship the engine stops detecting is
  // soft-superseded (is_active=false) by CausalEngine.saveRelationships; without
  // this default the panel showed those stale rows forever (the "old stuff"
  // bug). Analytics callers can opt back in via includeInactive.
  if (!includeInactive) {
    query = query.eq('is_active', true);
  }

  // Order by LAST CONFIRMED, not first detected. This is not cosmetic: the
  // table holds physical duplicates per logical relationship (see this file's
  // header — one gir→scoring relationship 1,831×) and `dedupeAndRank` keeps the
  // FIRST row per natural key, so this column picks the SURVIVOR. `created_at`
  // is frozen at first detection, so it kept whichever duplicate was inserted
  // earliest — potentially one the engine has long since stopped confirming.
  // (It does NOT set display order; dedupeAndRank re-sorts by actionability.)
  const { data, error } = await query
    .order('updated_at', { ascending: false })
    .limit(FETCH_LIMIT);

  if (error) {
    await logServerError(
      `getPlayerCausalRelationships fetch failed: ${error.message ?? String(error)}`,
      { action: 'causal-relationships.fetchPlayerRowsDeduped', playerId },
    );
    // Deliberate, not a swallow — getPlayerCausalRelationships's own
    // docstring commits to this: "[] on any auth failure or DB error
    // (honest-empty; the panel renders a calm empty state)". The caller
    // (the player CoachHelm route) already fetches this inside a Promise.all
    // alongside independent goals/stats/suggestions queries under one
    // shared try/catch — making this throw would take those down too on a
    // causal-relationships-only blip, which is a strictly worse outcome
    // than the documented honest-empty contract. Failure is logged above.
    return [];
  }

  const raw = (data ?? []) as unknown as RawCausalRow[];
  return dedupeAndRank(includeInactive ? raw : await applyReadGates(supabase, playerId, raw));
}

const TEAM_FETCH_CONCURRENCY = 8;

/** Split into fixed-size, order-preserving batches for bounded concurrent fan-out. */
function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

/**
 * Fetch (newest-first, capped) + dedupe MANY players' causal relationships.
 *
 * NOT a single `.in('player_id', ...)` query — that was the original shape
 * here and it is WRONG. `supabase/config.toml` sets PostgREST's `max_rows` to
 * 1000, which hard-caps EVERY response at 1000 rows regardless of any
 * `.limit(...)` the client sends. A single `.in()` query ordered
 * `created_at desc` for the whole roster shares that one 1000-row budget
 * across every player: one high-volume player (there are 2,000+ row players
 * on this table per the header) can fill the entire response by themselves,
 * silently starving every teammate ordered behind them — their relationships
 * just vanish from the team panel with no error surfaced anywhere.
 *
 * The fix is PER-PLAYER queries (each with its own real `FETCH_LIMIT`, safely
 * under `max_rows`) run CONCURRENTLY in bounded batches of
 * `TEAM_FETCH_CONCURRENCY` via `Promise.all` — this keeps the N+1-avoidance
 * latency win (parallelism) this function was written for, while giving every
 * player a fair, independent row budget and bounding total in-flight work.
 * Assumes the caller has already authorized access to `teamId`/`playerIds`.
 */
async function fetchTeamRowsDeduped(
  supabase: Awaited<ReturnType<typeof createClient>>,
  playerIds: string[],
  includeInactive = false,
): Promise<Record<string, CausalRelationshipRow[]>> {
  const out: Record<string, CausalRelationshipRow[]> = {};

  for (const batch of chunk(playerIds, TEAM_FETCH_CONCURRENCY)) {
    const batchResults = await Promise.all(
      batch.map(async (playerId) => {
        // Table is not in the generated types yet.
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        let query = (supabase.from('golf_causal_relationships' as any) as any)
          .select(SELECT_COLUMNS)
          .eq('player_id', playerId);

        // Default to ACTIVE rows only (see fetchPlayerRowsDeduped for why).
        if (!includeInactive) {
          query = query.eq('is_active', true);
        }

        // Last-confirmed, matching fetchPlayerRowsDeduped — the two reads must
        // pick the same duplicate or a coach and a player see different rows
        // for the same relationship.
        const { data, error } = await query
          .order('updated_at', { ascending: false })
          .limit(FETCH_LIMIT);

        if (error) {
          await logServerError(
            `getTeamCausalRelationships fetch failed: ${error.message ?? String(error)}`,
            {
              action: 'causal-relationships.fetchTeamRowsDeduped',
              playerId,
              metadata: { teamSize: playerIds.length },
            },
          );
          return null;
        }

        const raw = (data ?? []) as unknown as RawCausalRow[];
        return {
          playerId,
          rows: includeInactive ? raw : await applyReadGates(supabase, playerId, raw),
        };
      }),
    );

    for (const result of batchResults) {
      if (!result) continue;
      // Only include players who actually have relationships (honest-empty:
      // players with zero rows are absent from the map).
      const deduped = dedupeAndRank(result.rows);
      if (deduped.length > 0) out[result.playerId] = deduped;
    }
  }

  return out;
}

/**
 * Player-scoped read. Auth: the authenticated caller must BE the player
 * (self-access) or a coach who staffs a team the player is an active member of
 * (mirrors `verifyPlayerAccess`). Returns a de-duplicated, actionability-sorted
 * list. Returns `[]` on any auth failure or DB error (honest-empty; the panel
 * renders a calm empty state — never a fabricated relationship).
 */
async function getPlayerCausalRelationshipsImpl(
  playerId: string,
  opts?: { includeInactive?: boolean },
): Promise<CausalRelationshipRow[]> {
  if (!playerId) return [];

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];

  const access = await verifyPlayerAccess(playerId, user.id, supabase);
  if (!access.allowed) return [];

  return fetchPlayerRowsDeduped(supabase, playerId, opts?.includeInactive ?? false);
}

const observedGetPlayerCausalRelationships = withAdminObserved(
  'getPlayerCausalRelationships',
  { sport: 'golf', feature: 'intelligence_dashboard' },
  getPlayerCausalRelationshipsImpl,
);

export async function getPlayerCausalRelationships(
  playerId: string,
  opts?: { includeInactive?: boolean },
): Promise<CausalRelationshipRow[]> {
  return observedGetPlayerCausalRelationships(playerId, opts);
}

/**
 * Team-scoped read. Auth: the authenticated caller must staff `teamId`
 * (`verifyTeamAccess`). Resolves the team's ACTIVE player_ids via
 * `golf_team_members`, then fetches + dedupes the WHOLE roster via bounded,
 * concurrent per-player queries (`fetchTeamRowsDeduped`). Returns a `Record<playerId,
 * CausalRelationshipRow[]>` (players with no rows are simply absent from the
 * map). Returns `{}` on an auth failure (no team, not staff). THROWS if the
 * roster membership read itself fails — the caller (the intelligence
 * dashboard) already catches this action individually for exactly that
 * reason, so a member-list outage does not read as "nobody has any
 * relationships."
 */
async function getTeamCausalRelationshipsImpl(
  teamId: string,
  opts?: { includeInactive?: boolean },
): Promise<Record<string, CausalRelationshipRow[]>> {
  if (!teamId) return {};

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return {};

  const access = await verifyTeamAccess(teamId, user.id, supabase);
  if (!access.allowed) return {};

  // Resolve active roster player_ids (team scope is via membership — the table's
  // own team_id column is NULL on every row, so it can't be filtered on).
  const { data: members, error: membersError } = await supabase
    .from('golf_team_members')
    .select('player_id')
    .eq('team_id', teamId)
    .eq('status', 'active');

  if (membersError) {
    await logServerError(
      `getTeamCausalRelationships members fetch failed: ${membersError.message ?? String(membersError)}`,
      { action: 'causal-relationships.getTeamCausalRelationships', metadata: { teamId } },
    );
    // Throw rather than degrade to {}: the intelligence dashboard's own
    // Promise.all wraps this exact call in `.catch(() => ({}))` specifically
    // because this action can fail independently of the team's other
    // widgets (see the comment above that Promise.all). Swallowing here too
    // made a real member-list failure indistinguishable from "no players
    // have any causal relationships yet" with no way for the page to know.
    throw new Error('Failed to resolve team roster for causal relationships');
  }

  const playerIds = (members ?? [])
    .map((m) => m.player_id)
    .filter((id): id is string => Boolean(id));

  if (playerIds.length === 0) return {};

  // Per-player queries in bounded concurrent batches (see fetchTeamRowsDeduped
  // for why one shared `.in()` query is wrong here). Players with zero rows —
  // e.g. Tyler Passmore — are absent from the map, and the panel renders its
  // calm empty state via `?? []`.
  return fetchTeamRowsDeduped(supabase, playerIds, opts?.includeInactive ?? false);
}

const observedGetTeamCausalRelationships = withAdminObserved(
  'getTeamCausalRelationships',
  { sport: 'golf', feature: 'intelligence_dashboard' },
  getTeamCausalRelationshipsImpl,
);

export async function getTeamCausalRelationships(
  teamId: string,
  opts?: { includeInactive?: boolean },
): Promise<Record<string, CausalRelationshipRow[]>> {
  return observedGetTeamCausalRelationships(teamId, opts);
}
