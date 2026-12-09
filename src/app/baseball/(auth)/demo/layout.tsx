import type { Metadata } from 'next';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata: Metadata = {
  title: 'Live Demo | BaseballHelm',
  description:
    'Step inside a fully-populated BaseballHelm program — live roster, practice plans, and CoachHelm AI insights. No signup, no credit card.',
  manifest: '/baseball-manifest.webmanifest',
};

export default function DemoLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
