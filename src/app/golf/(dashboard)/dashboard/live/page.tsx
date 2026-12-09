import { redirect } from 'next/navigation';
import { getGolfSessionProfile } from '@/lib/auth/session';
import { NotRebuilt } from '@/clubhouse/shell/NotRebuilt';
import { ClubhouseLiveRoute } from '@/clubhouse/routes/live';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata = {
  title: 'Live',
  description: 'The players who are on the course right now, hole by hole',
};

export default async function LivePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await getGolfSessionProfile();
  if (!session) redirect('/golf/login');

  // Live rounds are a coach's page (a player's address goes to Home from the layout). Every other case renders in
  // place, never a redirect out of a role-conditional branch (the React #310 guard).
  if (!session.coach) {
    // The Clubhouse coach-only page (GAP-R-11), never the retired Fairway one; the layout normally sends a player Home first.
    return <NotRebuilt label="Live" coachOnly />;
  }
  return <ClubhouseLiveRoute params={await searchParams} />;
}
