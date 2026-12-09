import type { Metadata } from 'next';
import { PlanFormatRoute } from '@/clubhouse/routes/practice';
import { redirectUnlessClubhousePractice } from '@/clubhouse/routes/practice-gate';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata: Metadata = { title: 'Plan format' };

/** Practice › Plan format. */
export default async function Page() {
  await redirectUnlessClubhousePractice();
  return <PlanFormatRoute />;
}
