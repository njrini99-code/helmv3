import { ClubhouseWelcomeRoute } from '@/clubhouse/routes/auth';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

// Clubhouse's greeting after sign in: the stage is up straight away and the identity streams in (src/clubhouse/routes/auth.tsx).
export default function WelcomePage() {
  return <ClubhouseWelcomeRoute />;
}
