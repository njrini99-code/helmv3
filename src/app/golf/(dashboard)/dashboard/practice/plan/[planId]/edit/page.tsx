import type { Metadata } from 'next';
import { PracticeBuilderRoute } from '@/clubhouse/routes/practice';
import { redirectUnlessClubhousePractice } from '@/clubhouse/routes/practice-gate';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata: Metadata = { title: 'Edit plan' };

/** The practice builder. `?fill=1`: arriving from New plan's Ask CoachHelm, the helper starts at once. `?step=review`: the plan page's "Review and publish". */
export default async function Page({ params, searchParams }: { params: Promise<{ planId: string }>; searchParams: Promise<{ fill?: string; step?: string }> }) {
  await redirectUnlessClubhousePractice();
  const [{ planId }, { fill, step }] = await Promise.all([params, searchParams]);
  return <PracticeBuilderRoute planId={planId} fill={fill === '1'} step={step} />;
}
