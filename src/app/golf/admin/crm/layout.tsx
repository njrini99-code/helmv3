import type { Metadata } from 'next';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

// The CRM page is a client component, so its tab title lives here: 'Coach CRM · Admin' (GAP-R-17).
export const metadata: Metadata = { title: 'Coach CRM' };

export default async function CRMLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // /golf/admin/layout.tsx already performs the resilient session check and
  // admin-role gate for this entire subtree. Repeating both checks here added
  // another auth-server round trip to every CRM navigation and doubled the
  // chance that a transient GoTrue timeout looked like a signed-out session.
  return <>{children}</>;
}
