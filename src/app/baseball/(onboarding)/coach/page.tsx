import { redirect } from 'next/navigation';
import { Metadata } from 'next';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata: Metadata = {
  title: 'Coach Onboarding | Helm Sports',
  description: 'Complete your coaching profile setup to start connecting with talented baseball players.',
};

// Redirect to new cinematic onboarding flow
export default function LegacyCoachOnboarding() {
  redirect('/baseball/coach-onboarding');
}
