import type { Metadata } from 'next';
import { GateSignals } from '@/clubhouse/shell/GateSignals';
import { isFlagEnabled } from '@/lib/flags/is-enabled';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

/**
 * GolfHelm segment layout. It sets the document-title template. Fairway's avatar
 * tone moved to the admin layout (golf/admin/layout.tsx): Clubhouse, GolfHelm's
 * only UI, draws its own avatars and never reads it.
 *
 * Every golf route used to carry its own brand suffix ("| Helm Golf",
 * "| Helm Sports", "| GolfHelm", "| CoachHelm"), and the root template then
 * appended "| Helm Sports Labs" as well. The result was five brand spellings
 * and double suffixes in tab titles. Golf pages now declare a bare noun
 * ("Rounds") and this template adds the one GolfHelm suffix.
 * src/test/static/golf-title-suffix.test.ts enforces this.
 */
export const metadata: Metadata = {
  title: {
    template: '%s · GolfHelm',
    default: 'GolfHelm',
  },
};

/**
 * The front door's Bridge signals (GateSignals): on its pages only, and only with the `clubhouse_signals` switch on. The
 * switch lives in code (config/feature-flags.yml) and changes only with a deploy, so it is read once into the cache
 * (`'use cache'`): reading it reads no request, so the front door's pages stay static, and its expiry check's clock
 * read happens inside the cache instead of during prerender (Cache Components refuses a bare `new Date()` there).
 */
async function clubhouseSignalsEnabled(): Promise<boolean> {
  'use cache';
  return isFlagEnabled('clubhouse_signals', { skipTelemetry: true });
}

export default async function GolfLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <GateSignals enabled={await clubhouseSignalsEnabled()} />
    </>
  );
}
