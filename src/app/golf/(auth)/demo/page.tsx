import { ClubhouseDemoRoute } from '@/clubhouse/routes/auth';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

// Clubhouse's demo entry, over the same enterDemo.
export default function DemoPage() {
  return <ClubhouseDemoRoute />;
}
