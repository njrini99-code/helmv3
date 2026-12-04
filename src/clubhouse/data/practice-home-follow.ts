import 'server-only';
import { practiceTables } from '@/lib/golf/practice-db';
import { isPracticeMissing } from '@/lib/golf/practice-errors';
import { ownWorkRollUp } from '@/lib/golf/practice-followup';
import { chLogServer } from '../lib/track-server';
import type { ChPracticeFollow } from './practice-home-shape';

type Sb = Parameters<typeof practiceTables>[0];
type Answer<T> = { data: T[] | null; error: { code?: string; message: string } | null };

/** How many plans an `.in()` read names at once (the URL's length, helm-supabase). */
const CHUNK = 100;
/** Past plans whose own work and make-ups Home reads: the newest, as the list shows them. */
export const FOLLOW_PAST_CAP = 20;

const chunked = <T,>(list: T[]): T[][] => Array.from({ length: Math.ceil(list.length / CHUNK) }, (_, i) => list.slice(i * CHUNK, (i + 1) * CHUNK));

/** Every chunk's rows, or the first error (a missing table is not one: it leaves the line off without a log). */
async function readAll<T>(ids: string[], read: (part: string[]) => PromiseLike<Answer<T>>, what: string): Promise<T[] | null> {
  if (!ids.length) return [];
  const answers = await Promise.all(chunked(ids).map((part) => read(part)));
  const failed = answers.find((a) => a.error)?.error;
  if (failed) {
    if (!isPracticeMissing(failed.code ?? null)) chLogServer('practice.home', what, failed, 'practice_plans');
    return null;
  }
  return answers.flatMap((a) => a.data ?? []);
}

/**
 * PRAC-8 (owner pick A, 3 Dec 2026), the pure half: one quiet line a coach row. Seen by on a published plan still to come (the
 * plan bar's count: the roster's players who opened it); own work done and open make-ups on a plan that is over. A count that
 * didn't read is left off (undefined), never a zero.
 */
export function rollFollow(input: {
  seenIds: string[];
  pastIds: string[];
  roster: ReadonlySet<string>;
  opens: Array<{ plan_id: string; player_id: string }> | null;
  lines: Array<{ plan_id: string; player_id: string; block_id: string; version: number }> | null;
  marks: Array<{ plan_id: string; player_id: string; block_id: string }> | null;
  makeups: Array<{ source_plan_id: string; completed_at: string | null }> | null;
  liveVersion: ReadonlyMap<string, number>;
}): Map<string, ChPracticeFollow> {
  const out = new Map<string, ChPracticeFollow>();
  const put = (id: string, f: ChPracticeFollow) => out.set(id, { ...out.get(id), ...f });
  if (input.opens) {
    for (const id of input.seenIds) {
      const n = new Set(input.opens.filter((o) => o.plan_id === id && input.roster.has(o.player_id)).map((o) => o.player_id)).size;
      if (input.roster.size) put(id, { seen: { n, of: input.roster.size } });
    }
  }
  if (input.lines && input.marks) {
    for (const id of input.pastIds) {
      const v = input.liveVersion.get(id);
      const lines = input.lines.filter((l) => l.plan_id === id && l.version === v);
      if (!lines.length) continue;
      const r = ownWorkRollUp(lines, input.marks.filter((m) => m.plan_id === id), true);
      put(id, { ownWork: { done: r.done, of: r.of } });
    }
  }
  if (input.makeups) {
    for (const id of input.pastIds) {
      const open = input.makeups.filter((m) => m.source_plan_id === id && !m.completed_at).length;
      if (open) put(id, { makeups: open });
    }
  }
  return out;
}

/**
 * The reads behind it, batched for the team, never a read a row: who opened the coming published plans, and the own-work lines,
 * marks and make-ups of the newest past ones. Any read that fails leaves its line off; Home never fails for it.
 */
export async function loadRowFollow(sb: Sb, input: { seen: Array<{ id: string }>; past: Array<{ id: string; liveVersion: number | null }>; roster: ReadonlySet<string> }): Promise<Map<string, ChPracticeFollow>> {
  try {
    const db = practiceTables(sb);
    const seenIds = input.seen.map((p) => p.id);
    const past = input.past.filter((p) => p.liveVersion != null).slice(0, FOLLOW_PAST_CAP);
    const pastIds = past.map((p) => p.id);
    const [opens, lines, marks, makeups] = await Promise.all([
      readAll<{ plan_id: string; player_id: string }>(seenIds, (part) => db.from('golf_practice_plan_opens').select('plan_id, player_id').in('plan_id', part) as unknown as PromiseLike<Answer<{ plan_id: string; player_id: string }>>, 'seen by'),
      readAll<{ plan_id: string; player_id: string; block_id: string; version: number }>(pastIds, (part) => db.from('golf_practice_plan_lines').select('plan_id, player_id, block_id, version').in('plan_id', part) as unknown as PromiseLike<Answer<{ plan_id: string; player_id: string; block_id: string; version: number }>>, 'own work'),
      readAll<{ plan_id: string; player_id: string; block_id: string }>(pastIds, (part) => db.from('golf_practice_plan_line_done').select('plan_id, player_id, block_id').in('plan_id', part) as unknown as PromiseLike<Answer<{ plan_id: string; player_id: string; block_id: string }>>, 'own work done'),
      readAll<{ source_plan_id: string; completed_at: string | null }>(pastIds, (part) => db.from('golf_practice_plans').select('source_plan_id, completed_at').in('source_plan_id', part).eq('kind', 'makeup').eq('status', 'published') as unknown as PromiseLike<Answer<{ source_plan_id: string; completed_at: string | null }>>, 'make-ups'),
    ]);
    return rollFollow({ seenIds, pastIds, roster: input.roster, opens, lines, marks, makeups, liveVersion: new Map(past.map((p) => [p.id, p.liveVersion!])) });
  } catch (err: unknown) {
    chLogServer('practice.home', 'follow-up', err, 'practice_plans');
    return new Map();
  }
}
