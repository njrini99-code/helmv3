/**
 * CoachHelm Ask digests: one cron tick (`/api/cron/coachhelm-ask-digest`, hourly).
 *
 * In order, each step safe to repeat:
 *   1. Collect: digests whose wording is in a batch that has ended take the model's words, line by line where they pass the check
 *      (`wording.ts`), and the real cost replaces the reservation. A batch past 25 hours (the API's limit is 24) leaves the template.
 *   2. Write: for each team (CoachHelm on, not a test team), each tournament or qualifier that finished in the last 72 hours, and each
 *      coach on the team's staff without this event's digest, one digest with the template's words. The figures are computed once per
 *      event by the route's sources (the screens' loaders), never by the model. The unique (event_kind, event_id, coach_id) key makes a
 *      re-run write nothing twice.
 *   3. Word: the day's new digests go to the model in one Message Batch, as many as the day's cap leaves room for (each reserved at
 *      `DIGEST_RESERVE_USD`). Over the cap, without a key, or if the batch is refused, they keep the template.
 *   4. Push: only where the team turned it on (`golf_team_coachhelm_settings.preferences.ask_digest_push === true`, off by default),
 *      through the app's push path, which applies the coach's own CoachHelm push setting and quiet mode. The push names the event and a
 *      count, never a player or a figure. Pushed once (`push_sent_at`), after the wording settles or two hours after it was asked for.
 *
 * Nothing is sent to a player. Logs and the run summary carry counts and error codes only: no prompt, answer, name or figure.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/types/database';
import { chunkIds } from '@/lib/supabase/chunk-ids';
import type { DigestBatchClient } from './batch';
import { selectDigestLines } from './select';
import { coachesWithDigest, digestsToPush, digestsToWord, insertDigests, pendingDigests, probeDigests, spentSince, updateDigest, type DigestRow, type NewDigest } from './store';
import { DIGEST_LOOKBACK_HOURS, DIGEST_MIN_LINES, type DigestEventFigures, type DigestEventKind, type DigestLine } from './types';
import { batchCostUsd, digestBatchRequest, DIGEST_RESERVE_USD, mergeWording, parseWording, type LineRefusal } from './wording';

type Sb = SupabaseClient<Database>;

export interface DigestTeam {
  id: string;
  name: string;
  timezone: string;
}

export interface DigestEventRef {
  kind: DigestEventKind;
  id: string;
  name: string;
  finishedAt: string;
}

/** What the route binds from the Clubhouse loaders (`src/clubhouse/data/ask-digest.ts`). */
export interface DigestSources {
  finishedEvents(team: DigestTeam, since: Date, now: Date): Promise<{ events: DigestEventRef[]; failed: boolean }>;
  /** Null when the event's figures could not be read: no digest is written from a read that failed. */
  figures(team: DigestTeam, event: DigestEventRef, now: Date): Promise<DigestEventFigures | null>;
}

export interface DigestPushMessage {
  title: string;
  body: string;
  url: string;
}

export interface DigestRunDeps {
  sb: Sb;
  now: Date;
  sources: DigestSources;
  /** Null: no model (no key). Every digest keeps the template's words. */
  batch: DigestBatchClient | null;
  push(userId: string, message: DigestPushMessage): Promise<void>;
  /** The most the day's wording may cost, in dollars. */
  dailyCapUsd: number;
  /** Logs a fault with a code, never content. */
  fault(step: string, code: string | null): Promise<void>;
}

export interface DigestRunSummary {
  set_up: boolean;
  teams: number;
  events_finished: number;
  digests_written: number;
  skipped_thin: number;
  figures_failed: number;
  batches_collected: number;
  lines_model: number;
  lines_refused: Partial<Record<LineRefusal, number>>;
  sent_to_model: number;
  over_cap: number;
  pushed: number;
  errors: number;
}

export const ASK_PATH = '/golf/dashboard/coachhelm?view=ask';
/** A batch's results are complete within 24 hours; past this the request is treated as lost. */
const BATCH_GIVE_UP_MS = 25 * 3600_000;
/** A push waits this long for the model's words, then goes with the template's. */
const PUSH_WAIT_MS = 2 * 3600_000;
/** Requests per batch and per tick: far above a day's events, a bound on a bad day. */
const MAX_PER_BATCH = 100;

/** A failure with a code this file chose, safe to log. */
class StepError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

function emptySummary(): DigestRunSummary {
  return { set_up: true, teams: 0, events_finished: 0, digests_written: 0, skipped_thin: 0, figures_failed: 0, batches_collected: 0, lines_model: 0, lines_refused: {}, sent_to_model: 0, over_cap: 0, pushed: 0, errors: 0 };
}

const dayStartUtc = (now: Date) => `${now.toISOString().slice(0, 10)}T00:00:00.000Z`;

/** The push's words: the event and a count (the lines name players; a lock screen is not the place for them). */
export function digestPushMessage(eventName: string, lines: number): DigestPushMessage {
  return { title: `${eventName}: your digest`, body: `${lines} ${lines === 1 ? 'thing' : 'things'} from the event, ready in Ask.`, url: ASK_PATH };
}

async function collect(d: DigestRunDeps, s: DigestRunSummary): Promise<boolean> {
  if (!d.batch) return true;
  const pending = await pendingDigests(d.sb);
  if (!pending.ok) {
    if (pending.missing) return false;
    s.errors += 1;
    await d.fault('collect.read', pending.code);
    return true;
  }
  const byBatch = new Map<string, DigestRow[]>();
  for (const r of pending.value) if (r.wording_batch_id) byBatch.set(r.wording_batch_id, [...(byBatch.get(r.wording_batch_id) ?? []), r]);
  const settledAt = d.now.toISOString();
  for (const [batchId, rows] of byBatch) {
    try {
      const status = await d.batch.status(batchId);
      if (status !== 'ended') {
        const oldest = Math.min(...rows.map((r) => Date.parse(r.wording_requested_at ?? settledAt)));
        if (d.now.getTime() - oldest < BATCH_GIVE_UP_MS) continue;
        for (const r of rows) await updateDigest(d.sb, r.id, { wording: 'template', wording_settled_at: settledAt });
        continue;
      }
      const byId = new Map(rows.map((r) => [r.id, r]));
      const done = new Set<string>();
      for await (const res of d.batch.results(batchId)) {
        const row = byId.get(res.custom_id);
        if (!row) continue;
        done.add(row.id);
        if (res.result.type !== 'succeeded') {
          await updateDigest(d.sb, row.id, { wording: 'template', cost_usd: 0, wording_settled_at: settledAt });
          continue;
        }
        const merged = mergeWording(row.lines, parseWording(res.result.message));
        s.lines_model += merged.used;
        for (const [k, v] of Object.entries(merged.refused)) s.lines_refused[k as LineRefusal] = (s.lines_refused[k as LineRefusal] ?? 0) + (v ?? 0);
        await updateDigest(d.sb, row.id, {
          lines: merged.lines,
          wording: merged.used > 0 ? 'model' : 'template',
          cost_usd: Math.round(batchCostUsd(res.result.message.usage) * 1e6) / 1e6,
          wording_settled_at: settledAt,
        });
      }
      for (const r of rows) if (!done.has(r.id)) await updateDigest(d.sb, r.id, { wording: 'template', cost_usd: 0, wording_settled_at: settledAt });
      s.batches_collected += 1;
    } catch {
      s.errors += 1;
      await d.fault('collect.batch', 'batch_read_failed');
    }
  }
  return true;
}

async function teamsToRead(d: DigestRunDeps): Promise<{ teams: Array<DigestTeam & { push: boolean }>; error: string | null }> {
  const { data: teams, error } = await d.sb.from('golf_teams').select('id, name, timezone, is_test').eq('is_test', false).order('id', { ascending: true }).limit(1000);
  if (error) return { teams: [], error: error.code ?? 'teams' };
  const ids = (teams ?? []).map((t) => t.id);
  if (ids.length === 0) return { teams: [], error: null };
  const settings: Array<{ team_id: string; enabled: boolean; preferences: unknown }> = [];
  for (const chunk of chunkIds(ids)) {
    const { data, error: setErr } = await d.sb.from('golf_team_coachhelm_settings').select('team_id, enabled, preferences').in('team_id', chunk);
    if (setErr) return { teams: [], error: setErr.code ?? 'settings' };
    settings.push(...(data ?? []));
  }
  const byTeam = new Map(settings.map((r) => [r.team_id, r]));
  return {
    teams: (teams ?? [])
      // CoachHelm switched off for a team (the kill switch) means no digest either.
      .filter((t) => byTeam.get(t.id)?.enabled !== false)
      .map((t) => {
        const prefs = byTeam.get(t.id)?.preferences as Record<string, unknown> | null | undefined;
        return { id: t.id, name: t.name, timezone: t.timezone, push: prefs?.ask_digest_push === true };
      }),
    error: null,
  };
}

async function write(d: DigestRunDeps, s: DigestRunSummary, teams: DigestTeam[]): Promise<boolean> {
  const since = new Date(d.now.getTime() - DIGEST_LOOKBACK_HOURS * 3600_000);
  for (const team of teams) {
    s.teams += 1;
    try {
      const found = await d.sources.finishedEvents(team, since, d.now);
      if (found.failed) {
        s.errors += 1;
        await d.fault('events', 'events_read_failed');
      }
      if (found.events.length === 0) continue;
      const { data: staff, error: staffErr } = await d.sb.from('golf_team_coach_staff').select('coach_id').eq('team_id', team.id);
      if (staffErr) throw new StepError(staffErr.code ?? 'staff');
      const coaches = [...new Set((staff ?? []).map((r) => r.coach_id).filter((c): c is string => !!c))];
      if (coaches.length === 0) continue;
      for (const ev of found.events) {
        s.events_finished += 1;
        const have = await coachesWithDigest(d.sb, ev.kind, ev.id);
        if (!have.ok) {
          if (have.missing) return false;
          throw new StepError(have.code ?? 'digest_read');
        }
        const owed = coaches.filter((c) => !have.value.has(c));
        if (owed.length === 0) continue;
        const figures = await d.sources.figures(team, ev, d.now);
        if (!figures) {
          s.figures_failed += 1;
          continue;
        }
        const lines = selectDigestLines(figures);
        if (lines.length < DIGEST_MIN_LINES) {
          s.skipped_thin += 1;
          continue;
        }
        const rows: NewDigest[] = owed.map((coach_id) => ({
          team_id: team.id,
          coach_id,
          event_kind: ev.kind,
          event_id: ev.id,
          event_name: ev.name.slice(0, 200),
          finished_at: ev.finishedAt,
          lines,
          figures: figures as unknown as Record<string, unknown>,
          wording: 'template',
          wording_requested_at: null,
          push_sent_at: null,
          cost_usd: 0,
          created_at: d.now.toISOString(),
        }));
        const inserted = await insertDigests(d.sb, rows);
        if (!inserted.ok) {
          if (inserted.missing) return false;
          throw new StepError(inserted.code ?? 'insert');
        }
        s.digests_written += inserted.value;
      }
    } catch (err) {
      s.errors += 1;
      // A code this file chose, never a message: a loader's error text could carry a name or a figure.
      await d.fault('write', err instanceof StepError ? err.code : 'unexpected');
    }
  }
  return true;
}

async function word(d: DigestRunDeps, s: DigestRunSummary): Promise<void> {
  if (!d.batch) return;
  const since = new Date(d.now.getTime() - 24 * 3600_000).toISOString();
  const [rows, spent] = await Promise.all([digestsToWord(d.sb, since, MAX_PER_BATCH), spentSince(d.sb, dayStartUtc(d.now))]);
  if (!rows.ok || !spent.ok) {
    s.errors += 1;
    await d.fault('word.read', (!rows.ok ? rows.code : null) ?? (!spent.ok ? spent.code : null));
    return;
  }
  if (rows.value.length === 0) return;
  const room = Math.max(0, Math.floor((d.dailyCapUsd - spent.value) / DIGEST_RESERVE_USD));
  const send = rows.value.slice(0, room);
  s.over_cap += rows.value.length - send.length;
  if (send.length === 0) return;
  let batchId: string;
  try {
    batchId = (await d.batch.create(send.map((r) => digestBatchRequest(r.id, { kind: r.event_kind, eventName: r.event_name }, r.lines as DigestLine[])))).id;
  } catch {
    // Refused or unreachable: the rows stay as they are and the next tick asks again (within the day they were written).
    s.errors += 1;
    await d.fault('word.create', 'batch_create_failed');
    return;
  }
  const at = d.now.toISOString();
  for (const r of send) {
    const res = await updateDigest(d.sb, r.id, { wording: 'pending', wording_batch_id: batchId, wording_requested_at: at, cost_usd: DIGEST_RESERVE_USD });
    if (!res.ok) {
      s.errors += 1;
      await d.fault('word.mark', res.code);
    }
  }
  s.sent_to_model += send.length;
}

async function pushOut(d: DigestRunDeps, s: DigestRunSummary, pushTeams: Set<string>): Promise<void> {
  if (pushTeams.size === 0) return;
  const since = new Date(d.now.getTime() - 24 * 3600_000).toISOString();
  const rows = await digestsToPush(d.sb, since);
  if (!rows.ok) {
    s.errors += 1;
    await d.fault('push.read', rows.code);
    return;
  }
  const due = rows.value.filter((r) => pushTeams.has(r.team_id) && (r.wording !== 'pending' || d.now.getTime() - Date.parse(r.wording_requested_at ?? d.now.toISOString()) >= PUSH_WAIT_MS));
  if (due.length === 0) return;
  const coachIds = [...new Set(due.map((r) => r.coach_id))];
  const userOf = new Map<string, string | null>();
  for (const chunk of chunkIds(coachIds)) {
    const { data: coaches, error } = await d.sb.from('golf_coaches').select('id, user_id').in('id', chunk);
    if (error) {
      s.errors += 1;
      await d.fault('push.coaches', error.code ?? null);
      return;
    }
    for (const c of coaches ?? []) userOf.set(c.id, c.user_id);
  }
  for (const r of due) {
    const userId = userOf.get(r.coach_id);
    // Marked first: a push that fails is not retried every hour (the card in Ask is the record either way).
    const marked = await updateDigest(d.sb, r.id, { push_sent_at: d.now.toISOString() });
    if (!marked.ok || !userId) continue;
    try {
      await d.push(userId, digestPushMessage(r.event_name, Array.isArray(r.lines) ? r.lines.length : 0));
      s.pushed += 1;
    } catch {
      s.errors += 1;
      await d.fault('push.send', 'push_failed');
    }
  }
}

export async function runAskDigest(d: DigestRunDeps): Promise<DigestRunSummary> {
  const s = emptySummary();
  const probe = await probeDigests(d.sb);
  if (!probe.ok) {
    // The held migration is not applied: nothing to do, and nothing to say about it every hour.
    if (probe.missing) return { ...s, set_up: false };
    s.errors += 1;
    await d.fault('probe', probe.code);
    return s;
  }
  if (!(await collect(d, s))) return { ...s, set_up: false };
  const { teams, error } = await teamsToRead(d);
  if (error) {
    s.errors += 1;
    await d.fault('teams', error);
    return s;
  }
  if (!(await write(d, s, teams))) return { ...s, set_up: false };
  await word(d, s);
  await pushOut(d, s, new Set(teams.filter((t) => t.push).map((t) => t.id)));
  return s;
}
