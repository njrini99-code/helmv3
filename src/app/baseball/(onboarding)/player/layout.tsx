import { Metadata } from 'next';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata: Metadata = {
  title: 'Player Onboarding | Helm Sports',
  description: 'Complete your player profile to start connecting with college baseball coaches and showcase your skills.',
  manifest: '/baseball-manifest.webmanifest',
};

export default function PlayerOnboardingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
