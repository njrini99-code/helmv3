import type { Metadata } from 'next';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata: Metadata = {
  title: 'Complete Signup | BaseballHelm',
  description: 'Complete your BaseballHelm account setup by choosing your role.',
  manifest: '/baseball-manifest.webmanifest',
};

export default function CompleteSignupLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
