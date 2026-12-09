import { getGolfSessionProfile } from '@/lib/auth/session';
import { getGolfDashboardRole } from '@/lib/auth/get-golf-dashboard-role';
import { ClubhouseClassesRoute } from '@/clubhouse/routes/classes';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export default async function GolfClassesPage() {
  // Clubhouse Classes: the player's classes. A coach has no Classes page; the Clubhouse frame shows them its
  // not-rebuilt state and never draws this segment.
  const session = await getGolfSessionProfile();
  if (session?.player && (await getGolfDashboardRole()) === 'player') return <ClubhouseClassesRoute />;
  return null;
}
