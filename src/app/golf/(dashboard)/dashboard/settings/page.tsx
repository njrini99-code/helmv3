import { ClubhouseSettingsRoute } from '@/clubhouse/routes/settings';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export default async function GolfSettingsPage({ searchParams }: { searchParams: Promise<{ section?: string }> }) {
  // Clubhouse Settings: coaches and players, one page with a section each.
  const { section } = await searchParams;
  return <ClubhouseSettingsRoute section={section} />;
}
