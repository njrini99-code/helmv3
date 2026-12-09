import { redirectToClubhouse } from '@/clubhouse/routes/alias';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

// L-004 (owner, 18 Nov 2026): creating a qualifier is a coach's; a player's address opens Qualifiers instead of a lock.
export default async function NewQualifierLayout({ children }: { children: React.ReactNode }) {
  await redirectToClubhouse({ player: '/golf/dashboard/qualifiers' });
  return children;
}
