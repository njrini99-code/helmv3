import type { Metadata } from 'next';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

// The page here is a client component and cannot export metadata, so its tab title lives in this layout.
export const metadata: Metadata = { title: 'Program' };

export default function ProgramLayout({ children }: { children: React.ReactNode }) {
  return children;
}
