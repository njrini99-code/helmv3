import { redirect } from 'next/navigation';

import { getActiveBaseballContext } from '@/lib/baseball/active-context';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export default async function TeamDashboardPage() {
  const context = await getActiveBaseballContext();
  if (!context) redirect('/baseball/login');

  const target =
    context.activeRole === 'coach'
      ? '/baseball/dashboard/command-center'
      : '/baseball/player/today';
  redirect(target);
}
