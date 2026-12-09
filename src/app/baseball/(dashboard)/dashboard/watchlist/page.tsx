import { requireRecruitingCoachRoute } from '@/lib/baseball/server-route-guards';
import WatchlistPageClient from './WatchlistPageClient';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export default async function WatchlistPage() {
  await requireRecruitingCoachRoute();
  return <WatchlistPageClient />;
}
