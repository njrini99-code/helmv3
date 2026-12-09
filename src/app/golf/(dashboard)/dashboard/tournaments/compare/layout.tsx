import { redirectToClubhouse } from '@/clubhouse/routes/alias';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

// L-004 (owner, 18 Nov 2026): tournaments/compare is a coach's page; a player's address opens Tournaments instead of a lock.
export default async function TournamentCompareLayout({ children }: { children: React.ReactNode }) {
  await redirectToClubhouse({ player: '/golf/dashboard/tournaments' });
  return children;
}
