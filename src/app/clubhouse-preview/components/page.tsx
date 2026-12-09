import { notFound } from 'next/navigation';
import { ComponentPlayground } from '@/clubhouse/preview/ComponentPlayground';
import '@/clubhouse/styles/tokens.css';
import '@/clubhouse/styles/base.css';
import '@/clubhouse/styles/motion.css';
import '@/clubhouse/styles/ui.css';
import '@/clubhouse/styles/controls.css';
import '@/clubhouse/styles/component-playground.css';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export default function ComponentPlaygroundPage() {
  if (process.env.NODE_ENV === 'production') notFound();
  return <ComponentPlayground />;
}
