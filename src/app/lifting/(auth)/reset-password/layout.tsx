import type { Metadata } from 'next';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata: Metadata = {
  title: 'Set New Password | Helm Lifting Lab',
  description: 'Set a new password for your Helm Lifting Lab account.',
};

export default function LiftingResetPasswordLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
