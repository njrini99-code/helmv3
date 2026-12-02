import type { SupabaseClient } from '@supabase/supabase-js';
import { fetchAllRowsResult } from '@/lib/supabase/fetch-all-rows';

/**
 * How a player reads a teammate's rounds: score and place only (owner decision Q6, 2026-12-02; players may be minors).
 *
 * Held migration 20261202140000 takes the teammate branch out of `golf_rounds_select` and `golf_readable_round_ids`, so a
 * player's own session reads only their own rows of `golf_rounds`, `golf_holes` and `golf_shots`. The two boards that show
 * teammates read through column-limited SECURITY DEFINER functions instead:
 *   - `golf_qualifier_board_rounds(uuid[])`: the Qualifiers board's round columns, completed non-test rounds only;
 *   - `golf_teammate_round_totals(uuid[])`: id, player, status and total (a player's Tournaments event).
 * Both admit the caller's own rounds and rounds on a team they are an active member of: the rows the old policy let a
 * teammate read, without the other columns. Coaches keep reading the table.
 *
 * Until the migration is applied the functions do not exist (PGRST202 / 42883); the read then falls back to the table,
 * which still admits teammates then, so this code ships first (HELD.md: the app deploys before the migration). Any other
 * error is returned as an error, never as an empty board.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Client = SupabaseClient<any, any, any>;
export type ReadError = { message: string; code?: string | null };
type Page<T> = PromiseLike<{ data: T[] | null; error: ReadError | null }>;
type Ranged<T> = { order: (column: string, opts: { ascending: boolean }) => { range: (from: number, to: number) => Page<T> } };

/** The most ids either function takes in one call (the migration's cap; `chunkIds`' size). */
export const TEAMMATE_READ_MAX_IDS = 200;

/** PostgREST's "no such function in the schema cache", and Postgres's own. */
export function isMissingFunction(error: ReadError | null | undefined): boolean {
  return !!error && (error.code === 'PGRST202' || error.code === '42883');
}

/** The Qualifiers board's columns of a round, as the function returns them and the table read selects them. */
export const BOARD_ROUND_COLUMNS =
  'id, qualifier_id, player_id, qualifier_round_number, total_score, score_to_par, round_date, course_name, holes_played, status, created_at';

export interface BoardRoundRow {
  id: string;
  qualifier_id: string | null;
  player_id: string;
  qualifier_round_number: number | null;
  total_score: number | null;
  score_to_par: number | null;
  round_date: string;
  course_name: string | null;
  holes_played: number | null;
  status: string | null;
  created_at: string | null;
}

export interface RoundTotalRow {
  id: string;
  player_id: string;
  status: string | null;
  total_score: number | null;
}

type Result<T> = { data: T[]; error: null } | { data: null; error: ReadError };

function tooMany(ids: readonly string[]): Result<never> | null {
  return ids.length > TEAMMATE_READ_MAX_IDS ? { data: null, error: { message: `at most ${TEAMMATE_READ_MAX_IDS} ids per read` } } : null;
}

async function viaFunctionOrTable<T>(rpc: () => Promise<{ data: T[] | null; error: ReadError | null }>, table: () => Promise<{ data: T[] | null; error: ReadError | null }>): Promise<Result<T>> {
  const first = await rpc();
  const res = isMissingFunction(first.error) ? await table() : first;
  return res.error ? { data: null, error: res.error } : { data: res.data ?? [], error: null };
}

/**
 * A player's read of the completed, non-test rounds of these qualifiers (at most 200 ids), every page (the 1,000-row cap
 * holds per page). Ordered by id.
 */
export async function readQualifierBoardRounds(supabase: Client, qualifierIds: readonly string[]): Promise<Result<BoardRoundRow>> {
  if (!qualifierIds.length) return { data: [], error: null };
  const refused = tooMany(qualifierIds);
  if (refused) return refused;
  const ids = [...qualifierIds];
  return viaFunctionOrTable<BoardRoundRow>(
    () =>
      fetchAllRowsResult<BoardRoundRow>((from, to) =>
        // Not in the generated types until the migration is applied in production.
        (supabase.rpc('golf_qualifier_board_rounds' as never, { p_qualifier_ids: ids } as never) as unknown as Ranged<BoardRoundRow>).order('id', { ascending: true }).range(from, to),
      ),
    () =>
      fetchAllRowsResult<BoardRoundRow>(
        (from, to) =>
          supabase
            .from('golf_rounds')
            .select(BOARD_ROUND_COLUMNS)
            .in('qualifier_id', ids)
            .eq('status', 'completed')
            .eq('is_test', false)
            .order('id', { ascending: true })
            .range(from, to) as unknown as Page<BoardRoundRow>,
      ),
  );
}

/** A player's read of these rounds' totals (at most 200 ids): id, player, status, total. Ordered by id. */
export async function readTeammateRoundTotals(supabase: Client, roundIds: readonly string[]): Promise<Result<RoundTotalRow>> {
  if (!roundIds.length) return { data: [], error: null };
  const refused = tooMany(roundIds);
  if (refused) return refused;
  const ids = [...roundIds];
  return viaFunctionOrTable<RoundTotalRow>(
    () =>
      fetchAllRowsResult<RoundTotalRow>((from, to) =>
        (supabase.rpc('golf_teammate_round_totals' as never, { p_round_ids: ids } as never) as unknown as Ranged<RoundTotalRow>).order('id', { ascending: true }).range(from, to),
      ),
    () =>
      fetchAllRowsResult<RoundTotalRow>(
        (from, to) => supabase.from('golf_rounds').select('id, player_id, status, total_score').in('id', ids).order('id', { ascending: true }).range(from, to) as unknown as Page<RoundTotalRow>,
      ),
  );
}
