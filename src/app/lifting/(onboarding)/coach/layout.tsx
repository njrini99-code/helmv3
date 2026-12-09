import type { Metadata } from 'next';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata: Metadata = {
  title: 'Welcome | Helm Lifting Lab',
  description: 'Set up your Helm Lifting Lab coaching profile.',
};

export default function LiftingCoachOnboardingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
