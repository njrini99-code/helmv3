// =============================================================================
// src/app/baseball/(dashboard)/dashboard/settings/integrations/page.tsx
//
// Wave 4 / packet: settings-os
//
// Server entry for the Integrations surface (v4 §Integrations Philosophy, route
// line 19). Lists per-team integration adapter CONTRACTS (levels 1-4). NO direct
// vendor calls and NO credentials — level 4 (direct API) rows are inert and stay
// pending_pilot until pilot evidence + explicit permission.
//
// Reads run through getProgramSettings (viewer caps) + listIntegrations, both
// wrapped in withBaseballAction so capability is enforced SERVER-SIDE. Writes
// re-validate can_manage_settings. revalidateSettings() now targets a page that
// actually renders.
// =============================================================================

import { redirect } from 'next/navigation';

import { createClient } from '@/lib/supabase/server';
import {
  getProgramSettings,
  listIntegrations,
} from '@/app/baseball/actions/program-settings';
import { BaseballUnauthorizedError } from '@/lib/baseball/with-baseball-action';
import { redirectOnUnauthorized } from '@/lib/baseball/redirect-on-unauthorized';
import { IntegrationsClient } from '@/components/baseball/settings/IntegrationsClient';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata = {
  title: 'Integrations',
  description:
    'Connection levels for stat and device sources. Adapter contracts only — no credentials stored.',
};

export default async function IntegrationsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect('/baseball/login?returnTo=/baseball/dashboard/settings/integrations');
  }

  // Both getters independently re-resolve auth (withBaseballAction). A
  // session that expires in the narrow window between the check above and
  // these calls throws BaseballUnauthorizedError, which must redirect to
  // login rather than raw-throw to error.tsx/Sentry. Any OTHER failure keeps
  // propagating.
  const { settings, integrations } = await redirectOnUnauthorized(
    async () => {
      const settings = await getProgramSettings();
      const integrations = await listIntegrations();
      return { settings, integrations };
    },
    (error) => error instanceof BaseballUnauthorizedError,
    '/baseball/dashboard/settings/integrations',
  );

  return (
    <IntegrationsClient
      teamName={settings.teamName}
      canManage={settings.viewerCanManageSettings}
      integrations={integrations}
    />
  );
}
