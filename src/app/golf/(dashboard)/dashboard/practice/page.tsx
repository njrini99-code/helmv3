import type { Metadata } from 'next';
import { PracticeHomeRoute } from '@/clubhouse/routes/practice';
import { redirectUnlessClubhousePractice } from '@/clubhouse/routes/practice-gate';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata: Metadata = { title: 'Practice' };

/** Practice, the tab. `?new=1` opens New plan. */
export default async function Page({ searchParams }: { searchParams: Promise<{ new?: string; template?: string; event?: string }> }) {
  await redirectUnlessClubhousePractice();
  const { new: open, template, event } = await searchParams;
  return <PracticeHomeRoute newPlan={open === '1'} template={template} event={event} />;
}
