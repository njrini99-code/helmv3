'use server';

import { after } from 'next/server';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { withAdminObserved } from '@/lib/admin/observed-action';
import { changeLines, diffVersions, parsePlanBody, parseVersionBody, pathFor, restoreLiveBody, toSaveBody, validatePlan, type PlanBodyV2 } from '@/lib/coachhelm/v3/practice-plan/model';
import { practiceRpc, practiceTables } from '@/lib/golf/practice-db';
import { fanOutPracticePlan, type PracticeNotice } from '@/lib/golf/practice-fanout';
import { isPracticeMissing, practiceErrorOf } from '@/lib/golf/practice-errors';
import { getValidTimezone } from '@/lib/calendar/timezone';
import { logServerError } from '@/lib/server-error-logger';
import { withActiveRoster } from '@/lib/golf/practice-roster';
import type { PracticeResult } from './practice-plans';

const when = (iso: string, zone: string, opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', { ...opts, timeZone: zone }).format(new Date(iso));

/** A first publish tells each player their own first stop (S-PLY.notify); a coach, or a player with no group, gets the plan's line. */
async function firstStopNotices(sb: Awaited<ReturnType<typeof createClient>>, body: PlanBodyV2, recipients: Recipient[], eventStart: Date, title: string, time: string): Promise<PracticeNotice[]> {
  const fallback = `${time} · Open the plan to see where you start`;
  const userIds = recipients.map((r) => r.user_id);
  const { data, error } = await sb.from('golf_players').select('id, user_id').in('user_id', userIds);
  // Without the players nobody can be told their own start; everyone still gets the plan's general notice.
  const playerOf = new Map((error ? [] : (data ?? [])).map((p) => [p.user_id, p.id]));
  const byBody = new Map<string, string[]>();
  for (const u of userIds) {
    const playerId = playerOf.get(u);
    const first = playerId ? pathFor(body, playerId, eventStart)[0] : undefined;
    const group = playerId ? body.groups.find((g) => g.players.includes(playerId)) : undefined;
    const line = first ? `${time} · You start on ${first.place}${group ? ` with Group ${group.name}` : ''}` : fallback;
    byBody.set(line, [...(byBody.get(line) ?? []), u]);
  }
  return [...byBody].map(([line, ids]) => ({ userIds: ids, title, body: line }));
}

interface Recipient {
  user_id: string;
  role?: string;
}

/**
 * `notify: 'defer'` is the Undo path: the fan-out waits for the caller (the 8 second hold) and Undo's take down tells nobody. Republish with only wording changes sends nothing.
 */
async function publishPracticePlanImpl(input: { planId: string; expectedVersion: number; notify: 'now' | 'defer' | 'none' }): Promise<PracticeResult<{ version: number; recipients: number; documentId: string | null; firstPublish: boolean }>> {

  const sb = await createClient();
  const db = practiceTables(sb);
  const { data: plan, error: readError } = await db.from('golf_practice_plans').select('id, title, body, event_id, version, published_version').eq('id', input.planId).maybeSingle();
  if (readError) return { success: false, error: 'Couldn’t publish the plan.', code: 'CH-17002', unavailable: isPracticeMissing(readError.code) };
  if (!plan) return { success: false, error: 'That plan is gone.', code: 'CH-17002' };
  const body = parsePlanBody(plan.body);
  if (!body) return { success: false, error: 'This plan was saved in a newer form.', code: 'CH-17201' };
  const { data: event, error: eventError } = plan.event_id ? await sb.from('golf_events').select('start_time, end_time, team_id').eq('id', plan.event_id).maybeSingle() : { data: null, error: null };
  // Without the practice there is no start to time the notices and the What changed lines from: nothing is published on a guess.
  if (eventError) return { success: false, error: 'Couldn’t publish the plan. Nothing was sent.', code: 'CH-17002' };
  // The team's clock is the settings zone every Practice loader reads (loadTeamZone): golf_teams.timezone is never written, so
  // every team published as New York and a Pacific 3 PM practice went out as 6:00 PM (audit 1 Dec 2026, P1).
  const zone = event ? await teamZone(sb, event.team_id) : getValidTimezone(null);
  const eventStart = event ? new Date(event.start_time) : new Date();
  const check = validatePlan(body, { eventStart, eventEnd: event?.end_time ? new Date(event.end_time) : undefined, zone });
  if (check.errors.length) return { success: false, error: check.errors.length === 1 ? check.errors[0]!.message : `Fix ${check.errors.length} problems to publish.`, code: check.errors.some((e) => e.code === 'CH-17116') ? 'CH-17116' : 'CH-17115' };

  let changes: ReturnType<typeof diffVersions> | null = null;
  if (plan.published_version != null) {
    const { data: live, error: liveError } = await db.from('golf_practice_plan_versions').select('body').eq('plan_id', plan.id).eq('version', plan.published_version).maybeSingle();
    // No earlier version to read means no "what changed" line, and the publish still stands.
    const prev = liveError ? null : parseVersionBody(live?.body);
    if (prev) changes = diffVersions(prev, body, eventStart, zone);
  }
  const notified = input.notify !== 'none' && !changes?.wordingOnly;
  const { data, error } = await practiceRpc(sb, 'golf_practice_plan_publish', { p_plan_id: input.planId, p_expected_version: input.expectedVersion, p_changes: changes ? changeLines(changes) : [], p_notified: notified });
  if (error) {
    const m = practiceErrorOf(error.message);
    return { success: false, error: m.token ? m.message : plan.published_version == null ? 'Couldn’t publish the plan. Nothing was sent.' : 'Couldn’t republish.', code: m.token ? m.code : plan.published_version == null ? 'CH-17002' : 'CH-17003', stale: m.token === 'practice_plan_stale', unavailable: isPracticeMissing(error.code) };
  }
  const row = (Array.isArray(data) ? data[0] : data) as { published_version: number; document_id: string | null; first_publish: boolean; recipients: Recipient[] | null } | null;
  if (!row) return { success: false, error: 'Couldn’t publish the plan.', code: 'CH-17002' };
  const recipients = row.recipients ?? [];
  if (input.notify === 'now' && notified && recipients.length) {
    const word = when(event?.start_time ?? new Date().toISOString(), zone, { weekday: 'long' });
    const time = when(event?.start_time ?? new Date().toISOString(), zone, { hour: 'numeric', minute: '2-digit' });
    const firstNotices = row.first_publish ? await firstStopNotices(sb, body, recipients, eventStart, `Practice plan for ${word}`, time) : [];
    const notices: PracticeNotice[] = row.first_publish ? firstNotices : [ { userIds: recipients.map((r) => r.user_id), title: `${word}’s plan changed`, body: changes?.changes[0]?.line ?? 'Open the plan to see what changed' }];
    after(() => fanOutPracticePlan(plan.id, row.published_version, row.first_publish ? 'published' : 'updated', notices));
  }
  // Clubhouse addresses: the old Fairway ones only redirect now (GAP-R-14).
  revalidatePath('/golf/dashboard/team');
  return { success: true, version: row.published_version, recipients: recipients.length, documentId: row.document_id, firstPublish: row.first_publish };
}

async function takeDownPracticePlanImpl(input: { planId: string; expectedVersion: number; notify: boolean; title?: string; body?: string }): Promise<PracticeResult<object>> {
  const sb = await createClient();
  const { data, error } = await practiceRpc(sb, 'golf_practice_plan_take_down', { p_plan_id: input.planId, p_expected_version: input.expectedVersion });
  if (error) {
    const m = practiceErrorOf(error.message);
    return { success: false, error: m.token ? m.message : 'Couldn’t take the plan down. Players can still see it.', code: 'CH-17004', stale: m.token === 'practice_plan_stale', unavailable: isPracticeMissing(error.code) };
  }
  const row = (Array.isArray(data) ? data[0] : data) as { plan_version: number; recipients: Recipient[] | null } | null;
  // Undo inside the window passes notify false: nobody was told, so nobody hears.
  if (input.notify && row?.recipients?.length) {
    const notices = [{ userIds: row.recipients.map((r) => r.user_id), title: input.title ?? 'A practice plan was taken down', body: input.body ?? 'It’s no longer on your Practice page.' }];
    after(() => fanOutPracticePlan(input.planId, row.plan_version, 'taken_down', notices));
  }
  // Clubhouse addresses: the old Fairway ones only redirect now (GAP-R-14).
  revalidatePath('/golf/dashboard/team');
  return { success: true };
}

/**
 * RULES R13, Discard edits: a published plan's draft goes back to what players have. The live version's body (with its Own work
 * lines put back) and title are saved over the draft, then published again telling nobody: an unchanged republish is what clears
 * "Edits not published" (the save keeps that flag once set), and its What changed is empty, so no player hears anything.
 */
async function discardPracticePlanEditsImpl(input: { planId: string; expectedVersion: number }): Promise<PracticeResult<{ version: number }>> {
  const sb = await createClient();
  const db = practiceTables(sb);
  const FAILED = 'Couldn’t discard your edits. The plan is as it was.';
  const { data: plan, error: planError } = await db.from('golf_practice_plans').select('id, status, published_version, body, step, active_variant').eq('id', input.planId).maybeSingle();
  if (planError) return { success: false, error: FAILED, code: 'CH-17003', unavailable: isPracticeMissing(planError.code) };
  const row = plan as { id: string; status: string; published_version: number | null; body: unknown; step: string | null; active_variant?: string | null } | null;
  if (!row) return { success: false, error: 'That plan is gone.', code: 'CH-17003' };
  if (row.status !== 'published' || row.published_version == null) return { success: false, error: 'This plan isn’t published, so there are no edits to discard.', code: 'CH-17003' };
  const draft = parsePlanBody(row.body);
  const [{ data: version, error: versionError }, { data: lines, error: linesError }] = await Promise.all([
    db.from('golf_practice_plan_versions').select('title, body').eq('plan_id', row.id).eq('version', row.published_version).maybeSingle(),
    db.from('golf_practice_plan_lines').select('block_id, player_id, line').eq('plan_id', row.id).eq('version', row.published_version),
  ]);
  // Without the live version, or its Own work lines, a discard would save a body players don't have: nothing is written.
  if (versionError || linesError) return { success: false, error: FAILED, code: 'CH-17003' };
  const live = version ? parseVersionBody((version as { body: unknown }).body) : null;
  if (!draft || !live) return { success: false, error: FAILED, code: 'CH-17201' };
  // A player who left since the publish would make the save refuse the whole body: they come out, as on every save.
  const body = await withActiveRoster(sb, { planId: row.id }, restoreLiveBody(draft, live, (lines ?? []) as Array<{ block_id: string; player_id: string; line: string }>, row.active_variant === 'rain' ? 'rain' : 'main'), 'practice.discardEdits');
  const saved = await practiceRpc(sb, 'golf_practice_plan_save', { p_event_id: null, p_plan_id: row.id, p_expected_version: input.expectedVersion, p_title: (version as { title: string }).title, p_step: row.step ?? 'blocks', p_body: toSaveBody(body) });
  if (saved.error) {
    const m = practiceErrorOf(saved.error.message);
    return { success: false, error: m.token === 'practice_plan_stale' ? m.message : FAILED, code: 'CH-17003', stale: m.token === 'practice_plan_stale' };
  }
  const savedRow = (Array.isArray(saved.data) ? saved.data[0] : saved.data) as { plan_version: number } | null;
  if (!savedRow) return { success: false, error: FAILED, code: 'CH-17003' };
  const published = await practiceRpc(sb, 'golf_practice_plan_publish', { p_plan_id: row.id, p_expected_version: savedRow.plan_version, p_changes: [], p_notified: false });
  if (published.error) return { success: false, error: 'Your edits were set back, but the plan still shows as edited. Publish to finish.', code: 'CH-17003' };
  const pubRow = (Array.isArray(published.data) ? published.data[0] : published.data) as { published_version: number } | null;
  revalidatePath('/golf/dashboard/practice');
  return { success: true, version: pubRow?.published_version ?? savedRow.plan_version };
}

/** The team's zone from golf_team_settings, as Clubhouse's loadTeamZone reads it (actions may not import Clubhouse data). */
async function teamZone(sb: Awaited<ReturnType<typeof createClient>>, teamId: string): Promise<string> {
  const { data, error } = await sb.from('golf_team_settings').select('timezone').eq('team_id', teamId).maybeSingle();
  if (error) await logServerError(`publishPracticePlan zone: ${error.message}`, { action: 'practice.publish', errorCode: 'CH-17002' }, 'warning');
  return getValidTimezone((data as { timezone?: string | null } | null)?.timezone ?? null);
}

const observedPublish = withAdminObserved('publishPracticePlan', { sport: 'golf', feature: 'practice_plans' }, publishPracticePlanImpl);
const observedTakeDown = withAdminObserved('takeDownPracticePlan', { sport: 'golf', feature: 'practice_plans' }, takeDownPracticePlanImpl);

export async function publishPracticePlan(input: Parameters<typeof publishPracticePlanImpl>[0]) {
  return observedPublish(input);
}
const observedDiscard = withAdminObserved('discardPracticePlanEdits', { sport: 'golf', feature: 'practice_plans' }, discardPracticePlanEditsImpl);
export async function discardPracticePlanEdits(input: { planId: string; expectedVersion: number }) {
  return observedDiscard(input);
}
export async function takeDownPracticePlan(input: Parameters<typeof takeDownPracticePlanImpl>[0]) {
  return observedTakeDown(input);
}
