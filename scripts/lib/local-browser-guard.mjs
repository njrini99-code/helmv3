// The Clubhouse browser suites start their own `next dev --webpack` with HELM_DEV_KEEP_ROUTES=1 (every compiled route
// stays in memory for the run). On the owner's 16 GB laptop those servers reached 8-9 GB on 2026-12-03, beside the
// sessions' own dev servers and type-checks, so locally they do not start one unless asked to. CI runs the same suites
// (clubhouse-quality.yml, clubhouse-journeys.yml, both with workflow_dispatch). docs/operations/GATES.md, "Dev servers".

/** Why a local run may not start its own dev server, or null when it may. Pure, for the test. */
export function localServerRefusal({ what, env }) {
  if (env.CI) return null; // a CI runner is one job, one server
  if (env.HELM_LOCAL_BROWSER_SUITE === '1') return null; // asked for on purpose
  return [
    `${what} would start its own \`next dev --webpack\` here, which peaks at 8-9 GB on this laptop.`,
    'Run it in CI instead (results and artifacts on the run page):',
    '  gh workflow run clubhouse-quality.yml --ref "$(git branch --show-current)"   # gate, motion, pixels; -f full=true, -f screens=true',
    '  gh workflow run clubhouse-journeys.yml --ref "$(git branch --show-current)"  # write journeys on a seeded local stack',
    'Or point it at a server you already have (`npm run dev`, Turbopack): CH_BASE=http://127.0.0.1:<port> for the',
    'Playwright suites, --base <url> for the sweep. HELM_LOCAL_BROWSER_SUITE=1 starts its own server anyway.',
  ].join('\n');
}

/** Throws the refusal, for a Playwright config or a script, when one applies. */
export function assertLocalServerAllowed(what, env = process.env) {
  const why = localServerRefusal({ what, env });
  if (why) throw new Error(why);
}
