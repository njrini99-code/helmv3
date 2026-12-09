import type { Metadata } from 'next';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata: Metadata = {
  title: 'Sign In',
  description: 'Sign in to your GolfHelm account to access your team dashboard.',
};

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
