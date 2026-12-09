import { notFound } from 'next/navigation';
import { ClubhouseFrame } from '@/clubhouse/shell/ClubhouseFrame';
import { PREVIEW_COACH, PREVIEW_SHELL } from '@/clubhouse/preview/fixtures';
import { ComponentGallery } from '@/clubhouse/preview/ComponentGallery';
import '@/clubhouse/styles/component-playground.css';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export default function ComponentGalleryPage() {
  if (process.env.NODE_ENV === 'production') notFound();
  return <ClubhouseFrame userData={PREVIEW_COACH} shell={PREVIEW_SHELL} pathname="/golf/dashboard/settings" forceRebuilt><ComponentGallery /></ClubhouseFrame>;
}
