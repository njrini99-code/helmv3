import { requireShowcaseOrgRoute } from '@/lib/baseball/server-route-guards';
import TeamsClient from './TeamsClient';
import type { Metadata } from 'next';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata: Metadata = { title: 'Teams' };

export default async function TeamsPage() {
  await requireShowcaseOrgRoute();
  return <TeamsClient />;
}
