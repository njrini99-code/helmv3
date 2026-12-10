import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { getGolfSessionProfile } from '@/lib/auth/session';
import { getGolfDashboardRole } from '@/lib/auth/get-golf-dashboard-role';
import { isClubhouseFor } from '@/clubhouse/gate';
import { ClubhouseTournamentsRoute } from '@/clubhouse/routes/tournaments';

export const metadata: Metadata = { title: 'Link rounds' };

/**
 * /golf/dashboard/tournaments/links (P016 Tournaments). Clubhouse only: for a role Clubhouse doesn't draw it is not
 * found (there is no Fairway page for it). Rendered in place (D-23).
 */
export default async function TournamentLinksPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await getGolfSessionProfile();
  if (!session) redirect('/golf/login');
  if (!(await isClubhouseFor(await getGolfDashboardRole()))) notFound();
  return <ClubhouseTournamentsRoute view="links" search={await searchParams} />;
}
