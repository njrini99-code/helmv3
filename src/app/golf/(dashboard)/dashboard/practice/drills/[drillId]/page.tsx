import type { Metadata } from 'next';
import { PracticeDrillRoute, practiceDrillTitle } from '@/clubhouse/routes/practice';
import { redirectUnlessClubhousePractice } from '@/clubhouse/routes/practice-gate';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

/** GAP-R-08: the tab names the drill, not "Drill" on every one. */
export async function generateMetadata({ params }: { params: Promise<{ drillId: string }> }): Promise<Metadata> {
  const { drillId } = await params;
  return { title: await practiceDrillTitle(drillId) };
}

/** Practice is Clubhouse's: a Fairway user goes to the Calendar. */
export default async function Page({ params }: { params: Promise<{ drillId: string }> }) {
  await redirectUnlessClubhousePractice();
  const { drillId } = await params;
  return <PracticeDrillRoute drillId={drillId} />;
}
