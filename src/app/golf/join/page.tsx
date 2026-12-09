import { JoinCode } from '@/clubhouse/screens/auth/JoinCode';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

// /golf/join in Clubhouse: a team code, and nothing else; the same code goes to the same route (/golf/join/[code]).
export default function JoinTeamPage() {
  return <JoinCode />;
}
