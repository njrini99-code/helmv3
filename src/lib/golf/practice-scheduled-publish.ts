import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/types/database';
import { practiceRpc, practiceTables } from '@/lib/golf/practice-db';
import { fanOutPracticePlan } from '@/lib/golf/practice-fanout';
import { isPracticeMissing } from '@/lib/golf/practice-errors';
import { runPracticePublish } from '@/lib/golf/practice-publish-core';
import { logServerError, logServerEvent } from '@/lib/server-error-logger';

/**
 * The scheduled publish cron's work (RULES F6), one tick. Each due plan goes through `runPracticePublish`, the coach's own Publish,
 * with `golf_practice_plan_publish_scheduled` as the write: that function publishes as the coach who set the time (R19), refuses a
 * plan another run already has or that was cancelled (`practice_plan_not_due`), and one saved since this read (`practice_plan_stale`),
 * so two ticks never publish a plan twice.
 *
 * A plan that can't go (a problem in it, or a refusal a retry won't change: a cancelled practice, a coach who left the team) has its
 * schedule cleared and the coach who set it is told once: "Wednesday's plan didn't publish", with the reason. A failure with no
 * reason (the network, the database) is tried again each minute, and after 30 minutes it is treated the same way.
 */

type Sb = SupabaseClient<Database>;

/** How many plans one tick takes. A tick is a minute; a team's plans are few. */
const BATCH = 25;
/** A failure with no reason is retried for this long past the time the coach picked. */
const GIVE_UP_MS = 30 * 60_000;
/** Refusals that mean "not now", never "never". */
const WAIT_TOKENS = new Set(['practice_plan_stale', 'practice_plan_not_due']);

interface DueRow {
  id: string;
  version: number;
  publish_at: string;
}

export interface ScheduledRun {
  due: number;
  published: number;
  /** Not published, schedule cleared, the coach told. */
  failed: number;
  /** Left for the next tick (saved since the read, another run has it, or a failure to retry). */
  waiting: number;
  /** The migration isn't applied: nothing to do. */
  unavailable?: boolean;
}

export interface ScheduledDeps {
  fanOut: typeof fanOutPracticePlan;
}

export async function runScheduledPublishes(sb: Sb, now: Date = new Date(), deps: ScheduledDeps = { fanOut: fanOutPracticePlan }): Promise<ScheduledRun> {
  const run: ScheduledRun = { due: 0, published: 0, failed: 0, waiting: 0 };
  const { data, error } = await practiceTables(sb).from('golf_practice_plans').select('id, version, publish_at').not('publish_at', 'is', null).lte('publish_at', now.toISOString()).order('publish_at', { ascending: true }).limit(BATCH);
  if (error) {
    if (isPracticeMissing(error.code)) return { ...run, unavailable: true };
    throw new Error(`scheduled publish read: ${error.message}`);
  }
  const rows = (data ?? []) as DueRow[];
  run.due = rows.length;
  for (const row of rows) {
    const r = await runPracticePublish(sb, { planId: row.id, expectedVersion: row.version, notify: 'now' }, (args) => practiceRpc(sb, 'golf_practice_plan_publish_scheduled', args));
    if (r.success) {
      run.published++;
      await logServerEvent(`scheduled publish went: version ${r.version}, ${r.recipients} told`, { action: 'practice.scheduledPublish', featureArea: 'practice_plans' });
      continue;
    }
    // The function isn't there yet: the column is (we read it), so this is a partly applied migration. Nothing is lost.
    if (r.unavailable) return { ...run, unavailable: true };
    if (r.token && WAIT_TOKENS.has(r.token)) {
      run.waiting++;
      continue;
    }
    const reasoned = r.invalid || !!r.token;
    const overdue = now.getTime() - new Date(row.publish_at).getTime() > GIVE_UP_MS;
    if (!reasoned && !overdue) {
      run.waiting++;
      await logServerError(`scheduled publish will retry: ${r.error}`, { action: 'practice.scheduledPublish', errorCode: 'CH-17206' }, 'warning');
      continue;
    }
    // Clear the exact schedule this tick read; only the run that clears it learns the coach, so the coach is told once.
    const cleared = await practiceRpc(sb, 'golf_practice_plan_clear_publish_at', { p_plan_id: row.id, p_publish_at: row.publish_at });
    if (cleared.error) {
      run.waiting++;
      await logServerError(`scheduled publish clear failed: ${cleared.error.message}`, { action: 'practice.scheduledPublish', errorCode: 'CH-17206' }, 'error');
      continue;
    }
    const coach = typeof cleared.data === 'string' ? cleared.data : null;
    if (!coach) {
      run.waiting++;
      continue;
    }
    run.failed++;
    await logServerError(`scheduled publish didn't go: ${r.error}`, { action: 'practice.scheduledPublish', errorCode: 'CH-17206' }, 'warning');
    await deps.fanOut(row.id, row.version, 'schedule_failed', [{ userIds: [coach], ...scheduleFailedNotice(r.day ?? null, reasoned ? r.error : null) }]);
  }
  return run;
}

/** "Wednesday's plan didn't publish" with the reason ("Stations need groups."), or what to do when there isn't one. */
export function scheduleFailedNotice(day: string | null, reason: string | null): { title: string; body: string } {
  return {
    title: day ? `${day}’s plan didn’t publish` : 'A practice plan didn’t publish',
    body: reason ? `${reason} Nothing was sent. Open the plan to fix it and publish.` : 'Something went wrong, so nothing was sent. Open the plan and publish it.',
  };
}
