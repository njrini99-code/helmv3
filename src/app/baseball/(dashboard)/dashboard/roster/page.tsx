import { redirect } from 'next/navigation';
import { getActiveBaseballContext } from '@/lib/baseball/active-context';
import { getRoster } from '@/lib/baseball/read-models/roster';
import { RosterClient } from './RosterClient';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export default async function RosterPage() {
  const ctx = await getActiveBaseballContext();
  if (!ctx?.activeTeamId) {
    redirect('/baseball/dashboard/command-center');
  }

  const model = await getRoster(ctx.activeTeamId);

  return (
    <RosterClient
      teamId={ctx.activeTeamId}
      initialModel={model}
    />
  );
}
