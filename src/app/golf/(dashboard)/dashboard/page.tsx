import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getGolfSessionProfile } from '@/lib/auth/session';
import { getGolfDashboardRole } from '@/lib/auth/get-golf-dashboard-role';
import { resolveCoachActiveTeamForRequest } from '@/lib/golf/dashboard-request-cache';
import { chLogServer } from '@/clubhouse/lib/track-server';
import { loadCoachHome } from '@/clubhouse/data/home';
import { loadLiveRounds, loadPlayerLive } from '@/clubhouse/data/live-rounds';
import { CoachHome, CoachHomeNoTeam } from '@/clubhouse/screens/home/CoachHome';
import { loadPlayerHome } from '@/clubhouse/data/player-home';
import { PlayerHome, PlayerHomeNoTeam } from '@/clubhouse/screens/home/PlayerHome';
import { resolveClubhouseTeam } from '@/clubhouse/routes/team';
import { marksHint } from '@/clubhouse/lib/phone-hint';
import { formWindowSpan, parseFormWindow } from '@/clubhouse/data/span';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata: Metadata = { title: 'Home' };

export default async function GolfDashboardPage({
    searchParams,
}: {
    searchParams: Promise<{ range?: string }>;
}) {
    const params = await searchParams;
    // Home's Team scoring switch (Last 10, Season, All time; prod audit 2026-11-15, HOME-P-10). The rest of Home reads the season,
    // or all time on All time (span.ts `formWindowSpan`).
    const formWindow = parseFormWindow(params.range);
    const span = formWindowSpan(formWindow);

    // React.cache() dedupes getUser() + profile queries across the render tree.
    const session = await getGolfSessionProfile();
    if (!session) redirect('/golf/login');

    const { userId, coach, player } = session;

    // Home follows the dashboard layout's role (getGolfDashboardRole): an unfinished coach profile beside an onboarded
    // player one is a player here.
    const role = await getGolfDashboardRole();

    // ── Coach Home ──
    if (coach && role !== 'player') {
        // Request-scoped: the dashboard layout already resolved this exact team for this request
        // (dashboard-request-cache.ts). A failed team read throws to the route error.tsx with Try again (P002/P426); only
        // a coach with truly no team gets the no-team Home (CH-2307).
        let teamId: string | undefined;
        if (coach.organization_id) {
            const team = await resolveCoachActiveTeamForRequest(coach.organization_id, coach.id);
            if (team.status === 'failed') {
                chLogServer('route', 'coachTeam', new Error('team resolution read failed'), 'teams');
                throw new Error('Clubhouse: the coach team resolution read failed');
            }
            if (team.status === 'ok') teamId = team.teamId;
        }
        if (!teamId) return <CoachHomeNoTeam />;
        // Who is on the course rides beside Home's own reads and never fails them (loadLiveRounds catches its own).
        // The marks hint feeds Home's loader only: the live read starts beside it rather than after it (F-0032).
        const [home, live] = await Promise.all([
            marksHint().then((marks) => loadCoachHome({ teamId, coachName: coach.full_name || 'Coach', userId, coachId: coach.id, marks, span, formWindow })),
            loadLiveRounds({ teamId, viewer: { role: 'coach', playerId: null } }),
        ]);
        return <CoachHome data={home} live={live} />;
    }

    // ── Player Home ──
    if (player) {
        const team = await resolveClubhouseTeam(session);
        if (!team || team.role !== 'player') return <PlayerHomeNoTeam />;
        const [home, live] = await Promise.all([
            marksHint().then((marks) => loadPlayerHome({ teamId: team.teamId, playerId: team.playerId, firstName: player.first_name?.trim() || 'there', marks, span })),
            loadPlayerLive({ teamId: team.teamId, playerId: team.playerId }),
        ]);
        return <PlayerHome data={home} live={live} playerId={team.playerId} />;
    }

    // No role found — redirect to onboarding
    redirect('/golf/signup');
}
