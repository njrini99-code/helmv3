import { notFound } from 'next/navigation';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

/**
 * Catch-all for unmatched `/golf/dashboard/*` URLs (DASH-13). Without it a
 * mistyped or retired path falls through to the app-wide root 404, outside the
 * golf shell (and offering a Baseball button). Throwing here renders the
 * dashboard-scoped `not-found.tsx` inside the shell instead.
 */
export default function MissingDashboardRoute(): never {
  notFound();
}
