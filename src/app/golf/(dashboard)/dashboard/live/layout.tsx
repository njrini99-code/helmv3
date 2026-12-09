import { redirectToClubhouse } from '@/clubhouse/routes/alias';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

// Clubhouse: Live is rebuilt for the coach (routes/live.tsx); a player has no such page, so theirs opens Home.
export default async function LiveLayout({ children }: { children: React.ReactNode }) {
  await redirectToClubhouse({ player: '/golf/dashboard' });
  return children;
}
