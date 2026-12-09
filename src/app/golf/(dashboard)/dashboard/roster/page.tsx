import { redirect } from 'next/navigation';
import { Metadata } from 'next';
import { getGolfSessionProfile } from '@/lib/auth/session';
import { ClubhouseRosterRoute } from '@/clubhouse/routes/roster';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata: Metadata = {
  title: 'Roster',
  description: 'Manage your golf team roster, view player stats, and track team performance',
};

export default async function GolfRosterPage() {
  const session = await getGolfSessionProfile();
  if (!session) redirect('/golf/login');
  // Clubhouse Roster: a coach gets the coach's roster; a player gets their team's roster, read-only.
  return <ClubhouseRosterRoute />;
}
