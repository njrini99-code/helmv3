import type { Metadata } from 'next';
import { ClubhouseStatsRoute } from '@/clubhouse/routes/stats';
import type { ChFilterQuery } from '@/clubhouse/data/stats-filter';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata: Metadata = {
  title: 'Stats',
  description: 'View your golf performance statistics, strokes gained analysis, and scoring trends.',
};

interface GolfStatsPageProps {
  searchParams: Promise<{ player?: string; tab?: string; area?: string; window?: string } & ChFilterQuery>;
}

export default async function GolfStatsPage({ searchParams }: GolfStatsPageProps) {
  // Clubhouse Stats: team stats and player profiles, coaches and players, each with the permissions they already have.
  const params = await searchParams;
  return <ClubhouseStatsRoute player={params.player} window={params.window} tab={params.tab} area={params.area} query={params} />;
}
