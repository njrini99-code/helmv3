import { ClubhouseResetPasswordRoute } from '@/clubhouse/routes/auth';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

// The page the reset email's button opens: Clubhouse's, over the same token check, updateUser and request-a-new-link
// action. It reads nothing from the request; the link's token is read in the browser.
export default function ResetPasswordPage() {
  return <ClubhouseResetPasswordRoute />;
}
