import { SessionActivityProvider } from '@/components/providers/SessionActivityProvider';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

/**
 * /baseball/admin/* is idle-gated by the middleware (any sport path is), so it
 * must mount the activity tracker — WITHOUT it, nothing refreshes the
 * sb_last_activity marker and the idle gate bounces an actively-working admin
 * every ~5 minutes (2026-07-20 incident on the golf admin CRM). Auth/role
 * checks live in each page (e.g. demo-sessions does its own requireAdmin).
 */
export default function BaseballAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <SessionActivityProvider>{children}</SessionActivityProvider>;
}
