// SHIM — redirect-only page with NO next.config.mjs redirects() entry; add one, then retire this page
import { redirect } from 'next/navigation';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export default function StatsPage() {
  redirect('/baseball/dashboard/stats-center');
}
