import { requireBaseballPlayerRoute } from '@/lib/baseball/server-route-guards';
import { MyStatsClient } from './MyStatsClient';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata = {
  title: 'My Stats',
  description: 'View your personal batting and performance statistics',
};

export default async function MyStatsPage() {
  await requireBaseballPlayerRoute();
  return <MyStatsClient />;
}
