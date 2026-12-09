import { redirectToClubhouse } from '@/clubhouse/routes/alias';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

// Clubhouse: the selection workspace is /qualifiers/[id]/selection; Fairway's qualifier detail still links here (swap audit §14 D8).
export default async function QualifyingWorkspaceLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  // A player opening a coach's link lands on their own view of the qualifier, before any Fairway page code runs (F-0056).
  await redirectToClubhouse({
    coach: `/golf/dashboard/qualifiers/${encodeURIComponent(id)}/selection`,
    player: `/golf/dashboard/qualifiers/${encodeURIComponent(id)}`,
  });
  return children;
}
