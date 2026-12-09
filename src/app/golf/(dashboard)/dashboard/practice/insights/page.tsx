import type { Metadata } from 'next';
import { PracticeInsightsRoute } from '@/clubhouse/routes/practice';
import { redirectUnlessClubhousePractice } from '@/clubhouse/routes/practice-gate';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata: Metadata = { title: 'Practice insights' };

/** Practice is Clubhouse's: a Fairway user goes to the Calendar. A player goes to their own Practice (the route's coach gate). */
export default async function Page({ searchParams }: { searchParams: Promise<{ view?: string; weeks?: string }> }) {
  await redirectUnlessClubhousePractice();
  const { view, weeks } = await searchParams;
  return <PracticeInsightsRoute view={view} weeks={weeks} />;
}
