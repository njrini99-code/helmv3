import { redirect } from 'next/navigation';
import { Metadata } from 'next';
import { ClubhouseQualifiersRoute } from '@/clubhouse/routes/qualifiers';
// Only this address's own screen: a page loads every client component it imports on first paint (MAC-11).
import { QualifierForm } from '@/clubhouse/screens/qualifiers/QualifierForm';
import { getGolfSessionProfile } from '@/lib/auth/session';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata: Metadata = {
  title: 'New qualifier',
  description: 'Create a new team qualifier for player selection',
};

export default async function NewQualifierPage() {
  const session = await getGolfSessionProfile();
  if (!session) redirect('/golf/login');
  // Clubhouse Qualifiers: a coach's form; a player gets the coach-only state (D-23, D-30).
  return <ClubhouseQualifiersRoute view="new" screens={{ form: QualifierForm }} />;
}
