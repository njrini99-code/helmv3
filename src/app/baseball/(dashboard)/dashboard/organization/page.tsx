import { requireShowcaseOrgRoute } from '@/lib/baseball/server-route-guards';
import OrganizationClient from './OrganizationClient';
import type { Metadata } from 'next';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata: Metadata = { title: 'Organization' };

export default async function OrganizationPage() {
  await requireShowcaseOrgRoute();
  return <OrganizationClient />;
}
