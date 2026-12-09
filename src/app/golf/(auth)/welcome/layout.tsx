import type { ReactNode } from 'react';
import { WelcomeStage } from '@/clubhouse/screens/auth/WelcomeStage';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

/**
 * /golf/welcome's stage: the frame and the course. It is the segment's layout, so it sits above the segment's loading
 * boundary and its page and mounts once, from the prefetched loading state through the streamed greeting to the fold.
 * Drawn by loading.tsx and again by the page, it was two stages: the page's replaced the loading one as the page
 * arrived, so the course restarted under the greeting (the camera back to rest, the ball relaunched, the pines
 * popping in again).
 */
export default function WelcomeLayout({ children }: { children: ReactNode }) {
  return <WelcomeStage>{children}</WelcomeStage>;
}
