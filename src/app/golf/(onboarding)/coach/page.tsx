import type { Metadata } from 'next';
import { CoachOnboard } from '@/clubhouse/screens/onboard/CoachOnboard';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

// The tab and the app switcher name the step (GAP-R-08), not "GolfHelm".
export const metadata: Metadata = { title: 'Set up your team' };

// A new head coach's program setup, in Clubhouse: the same entry check (resolveGolfCoachEntry) and
// completeCoachOnboarding. /golf/coach/pending sits under this segment and draws its own page.
export default function GolfCoachOnboardingPage() {
  return <CoachOnboard />;
}
