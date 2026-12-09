import { redirect } from 'next/navigation';
import { Metadata } from 'next';
import { getGolfSessionProfile } from '@/lib/auth/session';
import { getGolfDashboardRole } from '@/lib/auth/get-golf-dashboard-role';
import { ClubhouseRecruitingRoute } from '@/clubhouse/routes/recruiting';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata: Metadata = {
  title: 'Recruiting',
  description: 'Track prospects from watchlist to commitment.',
};

export default async function RecruitingPage() {
  const session = await getGolfSessionProfile();
  if (!session) redirect('/golf/login');
  if (session.role !== 'coach' || !session.coach) {
    // Players don't get to see the prospect list; bounce them to their hub.
    redirect('/golf/dashboard');
  }

  // Coaches only. RLS on golf_recruits and golf_recruit_documents is the lock behind the redirect above. The page follows
  // the dashboard layout's role (getGolfDashboardRole): a coach row beside an onboarded player profile is drawn as a
  // player, and the Clubhouse frame shows them its coach-only state instead of this segment.
  if ((await getGolfDashboardRole()) === 'coach') return <ClubhouseRecruitingRoute />;
  return null;
}
