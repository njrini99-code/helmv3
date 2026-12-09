import { requireBaseballPlayerRoute } from '@/lib/baseball/server-route-guards';
import { MyStatsClient } from './MyStatsClient';

export const metadata = {
  title: 'My Stats',
  description: 'View your personal batting and performance statistics',
};

export default async function MyStatsPage() {
  await requireBaseballPlayerRoute();
  return <MyStatsClient />;
}
