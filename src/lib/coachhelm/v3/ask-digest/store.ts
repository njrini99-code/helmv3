/**
 * CoachHelm Ask digests: the table (`golf_coachhelm_ask_digests`, held migration 20261211150000).
 *
 * The table is not in the generated types until the migration is applied and `db:types` runs, so it is reached through an untyped
 * client here and nowhere else. Until it exists every read answers `missing` (Postgres 42P01, PostgREST PGRST205) and the cron writes
 * nothing: no error, no log line per tick.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/types/database';
import type { DigestEventKind, DigestLine, DigestWording } from './types';

export const DIGEST_TABLE = 'golf_coachhelm_ask_digests';

type Sb = SupabaseClient<Database>;
type Err = { code?: string | null; message: string } | null;

const MISSING = new Set(['42P01', 'PGRST205']);
export const isDigestTableMissing = (err: Err | undefined): boolean => !!err?.code && MISSING.has(err.code);

const loose = (sb: Sb) => (sb as unknown as SupabaseClient).from(DIGEST_TABLE);

export interface DigestRow {
  id: string;
  team_id: string;
  coach_id: string;
  event_kind: DigestEventKind;
  event_id: string;
  event_name: string;
  finished_at: string;
  lines: DigestLine[];
  wording: DigestWording;
  wording_batch_id: string | null;
  wording_requested_at: string | null;
  cost_usd: number | string;
  push_sent_at: string | null;
  created_at: string;
}

export type StoreRead<T> = { ok: true; value: T } | { ok: false; missing: boolean; code: string | null };

function fail<T>(err: NonNullable<Err>): StoreRead<T> {
  return { ok: false, missing: isDigestTableMissing(err), code: err.code ?? null };
}

/** Whether the table is there: one id, read. */
export async function probeDigests(sb: Sb): Promise<StoreRead<true>> {
  const { error } = await loose(sb).select('id').limit(1);
  return error ? fail(error) : { ok: true, value: true };
}

export async function pendingDigests(sb: Sb, limit = 500): Promise<StoreRead<DigestRow[]>> {
  const { data, error } = await loose(sb).select('id, lines, wording_batch_id, wording_requested_at, cost_usd').eq('wording', 'pending').limit(limit);
  return error ? fail(error) : { ok: true, value: (data ?? []) as DigestRow[] };
}

export async function coachesWithDigest(sb: Sb, kind: DigestEventKind, eventId: string): Promise<StoreRead<Set<string>>> {
  const { data, error } = await loose(sb).select('coach_id').eq('event_kind', kind).eq('event_id', eventId);
  return error ? fail(error) : { ok: true, value: new Set(((data ?? []) as Array<{ coach_id: string }>).map((r) => r.coach_id)) };
}

export interface NewDigest {
  team_id: string;
  coach_id: string;
  event_kind: DigestEventKind;
  event_id: string;
  event_name: string;
  finished_at: string;
  lines: DigestLine[];
  figures: Record<string, unknown>;
  /** The table's defaults, written out so a row reads the same whichever path made it. */
  wording: 'template';
  wording_requested_at: null;
  push_sent_at: null;
  cost_usd: 0;
  created_at: string;
}

/** Inserts, skipping a coach who already has this event's digest (the unique key): a re-run writes nothing twice. */
export async function insertDigests(sb: Sb, rows: NewDigest[]): Promise<StoreRead<number>> {
  if (rows.length === 0) return { ok: true, value: 0 };
  const { data, error } = await loose(sb).upsert(rows, { onConflict: 'event_kind,event_id,coach_id', ignoreDuplicates: true }).select('id');
  return error ? fail(error) : { ok: true, value: (data ?? []).length };
}

/** Digests written in the last day whose wording has not been asked for yet. */
export async function digestsToWord(sb: Sb, since: string, limit: number): Promise<StoreRead<DigestRow[]>> {
  const { data, error } = await loose(sb)
    .select('id, event_kind, event_name, lines')
    .eq('wording', 'template')
    .is('wording_requested_at', null)
    .gte('created_at', since)
    .order('created_at', { ascending: true })
    .limit(limit);
  return error ? fail(error) : { ok: true, value: (data ?? []) as DigestRow[] };
}

/** What wording requested since `since` (the start of the UTC day) cost or has reserved. */
export async function spentSince(sb: Sb, since: string): Promise<StoreRead<number>> {
  const { data, error } = await loose(sb).select('cost_usd').gte('wording_requested_at', since).limit(1000);
  if (error) return fail(error);
  return { ok: true, value: ((data ?? []) as Array<{ cost_usd: number | string }>).reduce((s, r) => s + Number(r.cost_usd || 0), 0) };
}

export async function updateDigest(sb: Sb, id: string, patch: Partial<Pick<DigestRow, 'lines' | 'wording' | 'wording_batch_id' | 'wording_requested_at' | 'push_sent_at'>> & { cost_usd?: number; wording_settled_at?: string }): Promise<StoreRead<true>> {
  const { error } = await loose(sb).update(patch).eq('id', id);
  return error ? fail(error) : { ok: true, value: true };
}

/** Digests written in the last day that have not been pushed. */
export async function digestsToPush(sb: Sb, since: string, limit = 200): Promise<StoreRead<DigestRow[]>> {
  const { data, error } = await loose(sb)
    .select('id, team_id, coach_id, event_name, lines, wording, wording_requested_at')
    .is('push_sent_at', null)
    .gte('created_at', since)
    .limit(limit);
  return error ? fail(error) : { ok: true, value: (data ?? []) as DigestRow[] };
}
