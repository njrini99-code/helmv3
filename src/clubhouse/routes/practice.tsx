import { cache } from 'react';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/States';
import { RefreshNotice } from '../ui/RefreshNotice';
import { notFound, redirect } from 'next/navigation';
import { isUuid } from '@/lib/utils/uuid';
import { createClient } from '@/lib/supabase/server';
import { practiceTables } from '@/lib/golf/practice-db';
import { isPracticeMissing } from '@/lib/golf/practice-errors';
import { chLogServer } from '../lib/track-server';
import { PlanFormat } from '../screens/coachhelm/plan/format/PlanFormat';
import { loadCoachPlan, loadPlanDrills, loadPlayerPlan, loadPlayerPractice } from '../data/practice-plan';
import { PrintStudio } from '../screens/practice/PrintStudio';
import { CoachPlanBar } from '../screens/practice/CoachPlanBar';
import { PlanRun } from '../screens/practice/PlanRun';
import { PlayerPractice } from '../screens/coachhelm/plan/player/PlayerPractice';
import { getGolfSessionProfile } from '@/lib/auth/session';
import { pickGolfDashboardRole } from '@/lib/auth/golf-dashboard-role';
import { PracticePlanSheet } from '../screens/coachhelm/plan/sheet/PracticePlanSheet';
import { PlanPageActions } from '../screens/coachhelm/plan/PlanPageActions';
import { NoTeam } from '../ui/NoTeam';
import { SectionBoundary } from '../ui/SectionBoundary';
import { resolveClubhouseTeam } from './team';
import { loadCoachPracticeHome, loadPlayerPracticeHome, loadPlanForBuilder } from '../data/practice-home';
import { PracticeHome } from '../screens/practice/PracticeHome';
import { PlayerPracticeHome } from '../screens/practice/PlayerPracticeHome';
import { Builder } from '../screens/practice/builder/Builder';
import type { PlanBodyV2 } from '@/lib/coachhelm/v3/practice-plan/model';
import { loadDrill, loadDrills, loadGroups, loadTemplates } from '../data/practice-library';
import { DrillPage, DrillsPage, GroupsPage, TemplatesPage } from '../screens/practice/LibraryPages';
import { PLAN_STARTERS } from '../screens/practice/starters';
import { loadDrillScoring, loadPlanScores } from '../data/practice-scores';
import { PlayerScores } from '../screens/practice/ScoreEntry';
import { DrillScoring } from '../screens/practice/ScoreFormatField';
import '../styles/coachhelm-plan.css';
import '../styles/practice.css';

const OFF = (
  <main className="ch-page" data-ch="practice">
    <EmptyState size="page" title="Practice isn’t on yet" body="Practice plans aren’t on for your team yet. Your practices are on the Calendar." action={<Button data-ctl="CTL-P017-001" href="/golf/dashboard/calendar">Go to Calendar</Button>} />
  </main>
);
/**
 * A Practice page whose read failed (GAP-S-06): named for the page that failed, the one failure line (FAILURE_COPY), and
 * no action of its own. The danger EmptyState brings PageRetry, which re-runs this page in place; a second "Try again"
 * that went to Practice home was the old shape.
 */
// FAILURE_COPY.page, written out: ui/Notices is a client module, and a server route can't read a value from one (it
// would get a client reference, not the string). __tests__/client-boundary.test.ts guards the import.
const FAILED_BODY = 'Nothing you saved is lost. Try again.';
const failed = (what: string, className = 'ch-page') => (
  <main className={className} data-ch="practice">
    <EmptyState size="page" tone="danger" title={`${what} didn’t load`} body={FAILED_BODY} />
  </main>
);

/** The team's sheet format didn't read (GAP-S-03): the plan shows in the standard format, and says so. */
const FORMAT_UNREAD = <RefreshNotice code="CH-13286" title="Your plan format didn’t load" body="This plan is shown in the standard format for now. Nothing you saved is lost. Try again." />;

/** A malformed id is a wrong link, not an outage (GAP-S-21, GAP-R-15): the Practice not-found page, with its way back. */
function idOrNotFound(id: string): string {
  if (!isUuid(id)) notFound();
  return id;
}

/**
 * Practice, the tab: the coach's plans with New plan, or the player's published ones. There is no feature flag: the page
 * draws "Practice isn't on yet" (OFF) only when the practice tables are missing (`isPracticeMissing`).
 */
export async function PracticeHomeRoute({ newPlan, template, event }: { newPlan?: boolean; template?: string; event?: string }) {
  const session = await getGolfSessionProfile();
  if (!session) redirect('/golf/dashboard/calendar');
  const team = await resolveClubhouseTeam(session);
  if (!team) {
    return (
      <main className="ch-page" data-ch="practice">
        <NoTeam code="CH-13395" coach={session.role !== 'player'} body="Once you’re on a team, practice plans show here." />
      </main>
    );
  }
  if (team.role === 'player') {
    const load = await loadPlayerPracticeHome(team.teamId, team.playerId);
    if (load.status === 'unavailable') return OFF;
    if (load.status === 'failed') return failed('Practice');
    return <PlayerPracticeHome data={load.data} />;
  }
  const load = await loadCoachPracticeHome(team.teamId);
  if (load.status === 'unavailable') return OFF;
  if (load.status === 'failed') return failed('Practice');
  // Use on a template: New plan opens with it as the start. An unknown one just opens New plan; one whose read failed
  // opens New plan too, and the sheet says the template didn't load (GAP-S-37) instead of starting blank unsaid.
  const starter = template ? PLAN_STARTERS.find((t) => t.id === template) : undefined;
  let from: { name: string; body: PlanBodyV2 } | null = starter ? { name: starter.name, body: starter.body } : null;
  let templateFailed = false;
  if (template && !starter) {
    const saved = await loadTemplates(team.teamId);
    templateFailed = saved.status === 'failed';
    const hit = saved.status === 'ready' ? saved.data.find((t) => t.id === template) : undefined;
    if (hit) from = { name: hit.name, body: hit.body };
  }
  return <PracticeHome data={load.data} openNew={!!newPlan} newEvent={event ?? null} template={from} templateFailed={templateFailed} />;
}

/** GAP-R-08: one read of a plan or a drill per request, shared by the page and its tab title (generateMetadata). */
const coachPlanOnce = cache(loadCoachPlan);
const playerPlanOnce = cache(loadPlayerPlan);
const drillOnce = cache(loadDrill);

/** A tab title's read that threw: logged, and the generic title stands. */
const titleReadFailed = (read: string) => (err: unknown): null => {
  chLogServer('practice', `title.${read}`, err);
  return null;
};

/**
 * GAP-R-08: the tab and the app switcher name the plan itself ("Tuesday short game"), as the page's title does, not
 * "Practice plan" on every plan. The generic name stands when the plan can't be read; the page says why.
 */
export async function practicePlanTitle(planId: string, fallback = 'Practice plan'): Promise<string> {
  const session = await getGolfSessionProfile().catch(titleReadFailed('session'));
  if (!session) return fallback;
  const team = await resolveClubhouseTeam(session).catch(titleReadFailed('team'));
  if (!team) return fallback;
  const load = await (team.role === 'player' ? playerPlanOnce(planId, team.playerId) : coachPlanOnce(planId)).catch(titleReadFailed('plan'));
  if (load?.status === 'ready' && load.coach && load.coach.teamId !== team.teamId) return fallback;
  return (load?.status === 'ready' && load.plan.title.trim()) || fallback;
}

/** GAP-R-08: a drill's tab names the drill ("Ladder putting"), or "Drill" when it can't be read. Drills are a coach's. */
export async function practiceDrillTitle(drillId: string): Promise<string> {
  const session = await getGolfSessionProfile().catch(titleReadFailed('session'));
  if (!session) return 'Drill';
  const team = await resolveClubhouseTeam(session).catch(titleReadFailed('team'));
  if (!team || team.role === 'player') return 'Drill';
  const load = await drillOnce(team.teamId, drillId).catch(titleReadFailed('drill'));
  return (load?.status === 'ready' && load.data?.name.trim()) || 'Drill';
}

/**
 * The coach's team for a Practice tab; a player goes to their own Practice. The role is the dashboard's
 * (`resolveClubhouseTeam`, through `pickGolfDashboardRole`), the one Home and the shell use, never `session.role`: an account
 * with a coach and a player profile got one rule here and another there (audit 1 Dec 2026, P1).
 */
async function coachTeam(): Promise<{ teamId: string } | null> {
  const session = await getGolfSessionProfile();
  if (!session) redirect('/golf/dashboard/calendar');
  const team = await resolveClubhouseTeam(session);
  if (team?.role === 'player') redirect('/golf/dashboard/practice');
  if (!team && pickGolfDashboardRole(session) === 'player') redirect('/golf/dashboard/practice');
  return team ? { teamId: team.teamId } : null;
}
const NO_TEAM = (
  <main className="ch-page" data-ch="practice">
    <NoTeam code="CH-13395" coach body="Once you’re on a team, practice plans show here." />
  </main>
);

export async function PracticeDrillsRoute() {
  const team = await coachTeam();
  if (!team) return NO_TEAM;
  const load = await loadDrills(team.teamId);
  if (load.status === 'unavailable') return OFF;
  if (load.status === 'failed') return failed('Drills');
  return <DrillsPage teamId={team.teamId} team={load.data.team} library={load.data.library} />;
}

export async function PracticeDrillRoute({ drillId }: { drillId: string }) {
  idOrNotFound(drillId);
  const team = await coachTeam();
  if (!team) return NO_TEAM;
  // Practice F5: a drill's scoring is read beside it; unread (or not on this database yet), the page goes on without it.
  const [load, scoring] = await Promise.all([drillOnce(team.teamId, drillId), loadDrillScoring(team.teamId, drillId)]);
  if (load.status === 'unavailable') return OFF;
  if (load.status === 'failed') return failed('This drill');
  // No such drill on this team: the Practice not-found page (one not-found voice, GAP-S-24).
  if (!load.data) notFound();
  return <DrillPage teamId={team.teamId} drill={load.data} scoring={scoring ? <DrillScoring teamId={team.teamId} drillId={drillId} scoring={scoring} /> : null} />;
}

export async function PracticeGroupsRoute() {
  const team = await coachTeam();
  if (!team) return NO_TEAM;
  const load = await loadGroups(team.teamId);
  if (load.status === 'unavailable') return OFF;
  if (load.status === 'failed') return failed('Groups');
  return <GroupsPage teamId={team.teamId} groups={load.data.groups} roster={load.data.roster} />;
}

export async function PracticeTemplatesRoute() {
  const team = await coachTeam();
  if (!team) return NO_TEAM;
  const load = await loadTemplates(team.teamId);
  if (load.status === 'unavailable') return OFF;
  if (load.status === 'failed') return failed('Templates');
  return <TemplatesPage teamId={team.teamId} templates={load.data} />;
}

/** The print studio, a coach's (N-00 4.14). A plan that won't load says so rather than printing nothing. */
export async function PracticePrintRoute({ planId }: { planId: string }) {
  idOrNotFound(planId);
  const team = await coachTeam();
  if (!team) return NO_TEAM;
  // A drills read that fails is not "this plan has no drills": the studio says the appendix is missing instead of printing a plan that looks whole.
  const [load, drills] = await Promise.all([coachPlanOnce(planId), loadPlanDrills(planId).then((list) => ({ list, unread: false }), () => ({ list: [], unread: true }))]);
  if (load.status === 'unavailable') return OFF;
  // A read that failed is never "it may have been removed" (GAP-S-03); only a plan that answered with nothing is not found.
  if (load.status === 'failed') return failed('This plan');
  if (load.status !== 'ready') notFound();
  // Another team's plan, by its address, is not found here: a coach works in their active team (audit 1 Dec 2026, P1).
  if (load.coach?.teamId !== team.teamId) notFound();
  // RULES R13: print is what players have. A published plan with edits prints its live version; a draft prints the draft.
  return <PrintStudio plan={load.coach?.livePlan ?? load.plan} drills={drills.list} drillsUnread={drills.unread} draft={load.coach?.status.status === 'draft'} planHref={`/golf/dashboard/practice/plan/${planId}`} />;
}

/** The builder, a coach's. A player on this address gets their own plan page's address; nothing of a draft reaches them. */
export async function PracticeBuilderRoute({ planId, fill }: { planId: string; fill?: boolean }) {
  const session = await getGolfSessionProfile();
  if (!session) redirect('/golf/dashboard/calendar');
  idOrNotFound(planId);
  const team = await resolveClubhouseTeam(session);
  if (team?.role === 'player' || (!team && pickGolfDashboardRole(session) === 'player')) redirect(`/golf/dashboard/practice/plan/${planId}`);
  if (!team) return NO_TEAM;
  const load = await loadPlanForBuilder(planId);
  if (load.status === 'unavailable') return OFF;
  if (load.status === 'failed') return failed('This plan', 'ch-page ch-prc-planpage');
  if (load.status !== 'ready') notFound();
  // Another team's plan, by its address, is not found here: a coach edits in their active team (audit 1 Dec 2026, P1).
  if (load.data.teamId !== team.teamId) notFound();
  return <Builder key={`${planId}:${load.data.version}`} data={load.data} autoFill={!!fill} />;
}

export async function PracticePlanRoute({ planId }: { planId: string }) {
  idOrNotFound(planId);
  const session = await getGolfSessionProfile();
  if (!session) redirect('/golf/dashboard/calendar');
  // The dashboard's role and active team (resolveClubhouseTeam), the rule Home and the shell use (audit 1 Dec 2026, P1).
  const team = await resolveClubhouseTeam(session);
  if (!team) return NO_TEAM;
  const player = team.role === 'player' ? { id: team.playerId } : null;
  const load = player ? await playerPlanOnce(planId, player.id) : await coachPlanOnce(planId);
  // Practice not on this database yet is its own state, the one the tab shows: never "it may have been removed".
  if (load.status === 'unavailable') return OFF;
  // A failed read is "didn't load" with Try again (GAP-S-03); only an answer of no plan (deleted, another team's, or not
  // published yet for a player) is the not-found page.
  if (load.status === 'failed') return failed('This plan', 'ch-page ch-prc-planpage');
  if (load.status !== 'ready') notFound();
  // Another team's plan, by its address, is not found: a coach works in their active team (audit 1 Dec 2026, P1).
  if (!player && load.coach?.teamId !== team.teamId) notFound();
  if (player) {
    const [practice, scores] = await Promise.all([loadPlayerPractice(planId, player.id), loadPlanScores(planId, { role: 'player', playerId: player.id })]);
    if (practice.status === 'ready') return <PlayerPractice data={practice.data} planId={planId} scores={scores?.drills.length ? <PlayerScores planId={planId} playerId={player.id} drills={scores.drills} results={scores.results} /> : null} everyone={<>{load.formatFailed && FORMAT_UNREAD}<PlanPageActions plan={load.plan} playerPlanId={null} inPage /><PracticePlanSheet plan={load.plan} /></>} />;
  }
  // Each part fails on its own (GAP-S-10, CH-13204): the coach's bar (status, Seen by, the live run) crashing keeps the
  // sheet, and the sheet crashing keeps the head and the bar.
  const runScores = !player && load.coach?.start && load.coach.status.status === 'published' ? await loadPlanScores(planId, { role: 'coach' }) : null;
  const coachBar =
    !player && load.coach ? (
      <SectionBoundary surface="practice.plan.bar" label="Status and sharing" code="CH-13204">
        <CoachPlanBar status={load.coach.status} after={load.coach.start && load.coach.status.status === 'published' ? <PlanRun planId={planId} title={load.coach.status.title} version={load.coach.status.version} body={load.coach.liveBody ?? load.coach.body} draft={load.coach.body} edited={load.coach.status.edited} start={load.coach.start} zone={load.coach.zone} serverNow={Date.now()} scores={runScores} /> : null} />
      </SectionBoundary>
    ) : null;
  return (
    <main className="ch-page ch-prc-planpage" data-ch="practice-plan" aria-labelledby="ch-prc-plan-title">
      {load.formatFailed && FORMAT_UNREAD}
      <PlanPageActions plan={load.plan} playerPlanId={player ? planId : null} printHref={player ? null : `/golf/dashboard/practice/print/${planId}`} coachBar={coachBar} />
      <SectionBoundary surface="practice.plan.sheet" label="The plan" code="CH-13204">
        <PracticePlanSheet plan={load.plan} />
      </SectionBoundary>
    </main>
  );
}

/**
 * Practice › Plan format, coach only. The current format's name and the published count are read here; a missing table
 * (or none set) reads as today's standard. A read that FAILS is said (GAP-S-07): never "GolfHelm standard" or "0
 * published" standing in for what couldn't be read, and no new format can be set over one that didn't read. A player
 * goes to their own Practice, as every other Practice page sends them (GAP-R-15), and a coach with no team gets NoTeam,
 * not a silent jump to Calendar.
 */
export async function PlanFormatRoute() {
  const team = await coachTeam();
  if (!team) return NO_TEAM;
  const sb = await createClient();
  const [format, published, next] = await Promise.all([
    practiceTables(sb).from('golf_practice_plan_formats').select('name').eq('team_id', team.teamId).maybeSingle(),
    practiceTables(sb).from('golf_practice_plans').select('id', { count: 'exact', head: true }).eq('team_id', team.teamId).not('published_version', 'is', null),
    // S-FMT.see: the newest plan, shown in the format. A missing table reads as none, and the link stays away.
    practiceTables(sb).from('golf_practice_plans').select('id, title').eq('team_id', team.teamId).order('updated_at', { ascending: false }).limit(1).maybeSingle(),
  ]);
  const unread = (e: { code?: string } | null) => !!e && !isPracticeMissing(e.code);
  const parts: Array<'format' | 'published'> = [];
  if (unread(format.error)) parts.push('format');
  if (unread(published.error)) parts.push('published');
  if (format.error && parts.includes('format')) chLogServer('practice.format', 'format', format.error, 'practice_plans');
  if (published.error && parts.includes('published')) chLogServer('practice.format', 'published count', published.error, 'practice_plans');
  const plan = next.error ? null : (next.data as { id: string; title?: string } | null);
  return (
    <PlanFormat
      teamId={team.teamId}
      unread={parts}
      current={(format.data as { name?: string } | null)?.name ?? 'GolfHelm standard'}
      published={parts.includes('published') ? null : (published.count ?? 0)}
      see={plan ? { label: `See ${plan.title ?? 'your plan'} in it`, href: `/golf/dashboard/practice/plan/${plan.id}` } : null}
    />
  );
}

/** The route's own states, for the preview's fixtures (GAP-S-29): the same markup, never a copy. */
export { OFF as PRACTICE_OFF, NO_TEAM as PRACTICE_NO_TEAM, failed as practiceFailed };
