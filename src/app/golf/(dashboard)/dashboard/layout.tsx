import type { Metadata } from 'next';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata: Metadata = {
  title: 'Dashboard',
  description: 'Your golf team dashboard: performance tracking, team management, and coaching tools.',
};

// The Clubhouse shell (the parent (dashboard)/layout.tsx) draws the frame, the CoachHelm launcher and the route
// transition; this segment only carries the metadata.
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return children;
}
