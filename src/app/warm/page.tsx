import type { Metadata } from 'next';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

/**
 * A page that renders nothing, on the server, on every request: `/api/cron/warm-pages` asks for it every two minutes
 * so the server function that holds every page (Clubhouse Home among them) always has a booted instance.
 *
 * Why: on Vercel, routes are bundled into functions, and every page shares one 25 MB function while the crons live in
 * their own. With a handful of players, that page function went idle between visits, and the next visit paid its boot:
 * a Guilford player's Home on the iPhone app at 1:21 PM on 4 Dec 2026 passed the proxy at 13:21:22 and the page's
 * instance only reached `register()` at 13:21:27 (Sentry traces ac362eb5…, 01414124…). Home's own reads take about
 * 0.6 s once booted.
 *
 * It must stay a dynamic page (route handlers go to a different function) and outside the proxy's matcher
 * (src/proxy.ts APP_SHELL_FILES), so a ping never refreshes a session or runs the marketing redirect.
 */

export const metadata: Metadata = { title: 'Helm', robots: { index: false, follow: false } };

export default function WarmPage() {
  return null;
}
