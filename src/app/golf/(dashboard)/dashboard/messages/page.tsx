import { ClubhouseMessagesRoute } from '@/clubhouse/routes/messages';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export default function GolfMessagesPage() {
  // Clubhouse Messages: coaches and players, on the shared realtime hooks and server actions.
  return <ClubhouseMessagesRoute />;
}
