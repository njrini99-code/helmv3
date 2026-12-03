'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { withAdminObserved } from '@/lib/admin/observed-action';
import { practiceRpc, practiceTables } from '@/lib/golf/practice-db';
import { isPracticeMissing, practiceErrorOf } from '@/lib/golf/practice-errors';
import { practiceTeamZone } from '@/lib/golf/practice-publish-core';
import { publishAtInstant } from '@/lib/golf/practice-schedule-time';
import type { PracticeResult } from './practice-plans';

/*
 * Scheduled publish (RULES F6). A team coach sets, changes or cancels the time a plan publishes itself; the minute cron
 * (/api/cron/practice-scheduled-publish) does the publish. The day and time arrive as the team's wall clock and are read in the
 * team's zone here, so the device's zone never decides when players are told. golf_practice_plan_set_publish_at is the check that
 * counts (a coach of the plan's team, a time in the future and before the practice); the reads here only say what went wrong.
 * Only async functions are exported: anything else exported from a 'use server' file becomes a server action.
 */

const FAILED_SET = 'Couldn’t schedule the publish. Nothing changed.';
const FAILED_CANCEL = 'Couldn’t cancel the scheduled publish. It still goes at its time.';

type Sb = Awaited<ReturnType<typeof createClient>>;

/** Signed in, and the plan is one this coach can read (plans are coach-only, so another team's plan reads as no row). */
async function coachPlan(sb: Sb, planId: string, failed: string): Promise<{ ok: true; teamId: string } | { ok: false; result: PracticeResult<never> }> {
  const { data: auth, error: authError } = await sb.auth.getUser();
  if (authError || !auth.user) return { ok: false, result: { success: false, error: 'Sign in again to change this plan.', code: 'CH-17020' } };
  const { data: plan, error } = await practiceTables(sb).from('golf_practice_plans').select('id, team_id').eq('id', planId).maybeSingle();
  if (error) return { ok: false, result: { success: false, error: failed, code: 'CH-17020', unavailable: isPracticeMissing(error.code) } };
  if (!plan) return { ok: false, result: { success: false, error: 'That plan is gone.', code: 'CH-17020' } };
  return { ok: true, teamId: (plan as { team_id: string }).team_id };
}

async function schedulePracticePublishImpl(input: { planId: string; date: string; time: string }): Promise<PracticeResult<{ publishAt: string }>> {
  const sb = await createClient();
  const plan = await coachPlan(sb, input.planId, FAILED_SET);
  if (!plan.ok) return plan.result;
  const zone = await practiceTeamZone(sb, plan.teamId);
  const at = publishAtInstant(input.date, input.time, zone);
  if (!at) return { success: false, error: 'Pick a day and a time.', code: 'CH-17020' };
  if (at.getTime() <= Date.now()) return { success: false, error: 'Pick a time that hasn’t passed.', code: 'CH-17020' };
  const { error } = await practiceRpc(sb, 'golf_practice_plan_set_publish_at', { p_plan_id: input.planId, p_publish_at: at.toISOString() });
  if (error) {
    const m = practiceErrorOf(error.message);
    return { success: false, error: m.token ? m.message : FAILED_SET, code: m.token ? m.code : 'CH-17020', unavailable: isPracticeMissing(error.code) };
  }
  revalidatePath(`/golf/dashboard/practice/plan/${input.planId}`);
  return { success: true, publishAt: at.toISOString() };
}

async function cancelScheduledPublishImpl(input: { planId: string }): Promise<PracticeResult<object>> {
  const sb = await createClient();
  const plan = await coachPlan(sb, input.planId, FAILED_CANCEL);
  if (!plan.ok) return plan.result;
  const { error } = await practiceRpc(sb, 'golf_practice_plan_set_publish_at', { p_plan_id: input.planId, p_publish_at: null });
  if (error) {
    const m = practiceErrorOf(error.message);
    return { success: false, error: m.token === 'practice_plan_forbidden' ? m.message : FAILED_CANCEL, code: 'CH-17020', unavailable: isPracticeMissing(error.code) };
  }
  revalidatePath(`/golf/dashboard/practice/plan/${input.planId}`);
  return { success: true };
}

const observedSchedule = withAdminObserved('schedulePracticePublish', { sport: 'golf', feature: 'practice_plans' }, schedulePracticePublishImpl);
const observedCancel = withAdminObserved('cancelScheduledPublish', { sport: 'golf', feature: 'practice_plans' }, cancelScheduledPublishImpl);

export async function schedulePracticePublish(input: { planId: string; date: string; time: string }) {
  return observedSchedule(input);
}
export async function cancelScheduledPublish(input: { planId: string }) {
  return observedCancel(input);
}
