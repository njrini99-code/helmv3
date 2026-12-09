import { ClubhouseSignupRoute } from '@/clubhouse/routes/onboard';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

// Clubhouse's sign-up: the intro, the code and the questions before the account, over the same gate, signupAction and
// onboarding actions.
export default function SignupPage() {
  return <ClubhouseSignupRoute />;
}
