import { redirect } from 'next/navigation';
import { Metadata } from 'next';
import { ClubhouseQualifiersRoute } from '@/clubhouse/routes/qualifiers';
// Only this address's own screen: a page loads every client component it imports on first paint (MAC-11).
import { QualifiersList } from '@/clubhouse/screens/qualifiers/QualifiersList';
import { getGolfSessionProfile } from '@/lib/auth/session';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata: Metadata = {
  title: 'Qualifiers',
  description: 'Track and manage team qualifiers for player selection and performance evaluation',
};

export default async function GolfQualifiersPage() {
  const session = await getGolfSessionProfile();
  if (!session) redirect('/golf/login');
  // Clubhouse Qualifiers: coaches and players, rendered in place (D-23, D-30).
  return <ClubhouseQualifiersRoute view="list" screens={{ list: QualifiersList }} />;
}
