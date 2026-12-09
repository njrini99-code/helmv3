import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { ClubhouseQualifiersRoute } from '@/clubhouse/routes/qualifiers';
// Only this address's own screen: a page loads every client component it imports on first paint (MAC-11).
import { QualifierSelection } from '@/clubhouse/screens/qualifiers/QualifierSelection';
import { getGolfSessionProfile } from '@/lib/auth/session';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata: Metadata = {
  title: 'Manage selections',
  description: 'Choose the coach’s picks and confirm the qualifier squad',
};

interface PageProps {
  params: Promise<{ id: string }>;
}

/** Manage selections (coach only; a player gets the Clubhouse coach-only state). */
export default async function QualifierSelectionPage({ params }: PageProps) {
  const { id } = await params;
  const session = await getGolfSessionProfile();
  if (!session) redirect('/golf/login');
  return <ClubhouseQualifiersRoute view="selection" id={id} screens={{ selection: QualifierSelection }} />;
}
