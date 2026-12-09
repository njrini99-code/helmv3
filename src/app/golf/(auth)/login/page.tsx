import { ClubhouseSignInRoute } from '@/clubhouse/routes/auth';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

// Clubhouse's sign in, over loginAction. It reads nothing from the request, so the segment stays static and a tap on
// Log in paints no loading boundary (src/clubhouse/routes/auth.tsx).
export default function LoginPage() {
  return <ClubhouseSignInRoute />;
}
