import { getGolfSessionProfile } from '@/lib/auth/session';
import { getGolfDashboardRole } from '@/lib/auth/get-golf-dashboard-role';
import { ClubhouseClassesRoute } from '@/clubhouse/routes/classes';

export default async function GolfClassesPage() {
  // Clubhouse Classes: the player's classes. A coach has no Classes page; the Clubhouse frame shows them its
  // not-rebuilt state and never draws this segment.
  const session = await getGolfSessionProfile();
  if (session?.player && (await getGolfDashboardRole()) === 'player') return <ClubhouseClassesRoute />;
  return null;
}
