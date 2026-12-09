import type { Metadata } from 'next';
import { ClubhousePlayerOnboardRoute } from '@/clubhouse/routes/onboard';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

// The tab and the app switcher name the step (GAP-R-08), not "GolfHelm".
export const metadata: Metadata = { title: 'Set up your profile' };

// A new player's questions after the account ("Your game", the photo, the member card), over the same
// completePlayerOnboarding with the same fields and join code (?joinCode=).
export default function PlayerOnboardingPage({ searchParams }: { searchParams?: Promise<{ joinCode?: string | string[] }> }) {
  return <ClubhousePlayerOnboardRoute searchParams={searchParams} />;
}
