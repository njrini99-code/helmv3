// =============================================================================
// src/app/baseball/(dashboard)/dashboard/settings/showcase-profile/page.tsx
//
// Wave 4 / packet: qa-screens (Settings routes coverage completeness)
//
// Showcase & Scout Profile Settings is an ACCEPTED consolidation: its controls live as a section of the
// single Program Settings page (one save surface, one capability gate). This
// dedicated spec route (v4 §Settings Architecture) resolves by redirecting to
// that section's anchor, so every route in the spec route map is reachable and
// deep-linkable without duplicating the editor or its server enforcement.
// =============================================================================

import { permanentRedirect } from 'next/navigation';
import { getBaseballSettingsAliasHref } from '@/lib/baseball/settings-route-aliases';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata = {
  title: 'Showcase & Scout Profile Settings',
};

export default function Page() {
  permanentRedirect(getBaseballSettingsAliasHref('showcase-profile'));
}
