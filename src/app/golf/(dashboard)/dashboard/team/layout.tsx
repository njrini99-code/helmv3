import { redirectToClubhouse } from '@/clubhouse/routes/alias';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

// Clubhouse: team settings live in Settings (a coach's Team section, a player's Golf section; owner, 2026-10-01).
export default async function TeamLayout({ children }: { children: React.ReactNode }) {
  await redirectToClubhouse({ coach: '/golf/dashboard/settings?section=team', player: '/golf/dashboard/settings?section=golf' });
  return children;
}
