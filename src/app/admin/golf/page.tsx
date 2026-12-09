import Link from 'next/link';
import { Activity, RadioTower } from 'lucide-react';
import { requireSuperAdmin } from '@/lib/admin/require-super-admin';
import { fetchGolfTab } from '@/lib/admin/data/golf';
import { fetchUsersTab } from '@/lib/admin/data/users';
import { fetchErrorsTab } from '@/lib/admin/data/errors';
import { BRIDGE_UI_SCOPE } from '@/lib/admin/bridge-scope';
import { fetchFeatureHealth, summarizeFeatureHealth } from '@/lib/admin/data/feature-health';
import type { RollupAFeatureAdoptionPayload, FeatureCountPair } from '@/app/golf/actions/admin/rollup-a';
import { Surface, StatStrip, StatTile, TrendChart, InlineNotice, type StatTileProps } from '@/components/fairway';
import { DEMO_TEAM_IDS } from '@/app/golf/actions/admin/demo-teams';
import { PanelBoundary } from '../_components/PanelBoundary';
import { PanelPageSkeleton } from '../_components/PanelSkeletons';
import { PanelNoData } from '../_components/PanelStates';
import { KpiTile } from '../_components/KpiTile';
import { TeamHealthTable } from '../_components/TeamHealthTable';
import { TeamCommandCard } from '../_components/TeamCommandCard';
import { PlayerWatchlist } from '../_components/PlayerWatchlist';
import { AskRequestsPanel } from '../_components/AskRequestsPanel';
import { LocalTime } from '../_components/LocalTime';
import { AutoRefresh } from '../_components/AutoRefresh';
import { DetailsDisclosure, TabHeader } from '../_components/TabHeader';
import { FeatureHealthRollup } from '../_components/FeatureHealthRollup';
import { honestRoundsDelta } from './honest-rounds-delta';
import { parseView, type AdminViewOf } from '@/lib/admin/views';
import { ViewRail } from '../_components/ViewRail';
import { GolfJourneyView } from './_components/GolfJourneyView';
import { QualifiersView } from './_components/QualifiersView';
import { SectionLabel } from '../_components/SectionLabel';
import type { Metadata } from 'next';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata: Metadata = { title: 'Golf' };

// StatTile's `format` takes number-flow's `Format` (Intl.NumberFormatOptions
// minus scientific/engineering notation) — narrow at the boundary like KpiTile does.
const USD_FORMAT = { style: 'currency', currency: 'USD' } as StatTileProps['format'];
const PERCENT_FORMAT: Intl.NumberFormatOptions = { style: 'percent', maximumFractionDigits: 1 };

/** "N of D (P%)" for an onboarding-style ratio row — no fabricated 0% when
 *  the denominator is zero, an honest `null` instead (caller renders a
 *  plain "no ... yet" string in that case). */
function ratioLabel(numerator: number, denominator: number): string | null {
  if (denominator <= 0) return null;
  const pct = Math.round((numerator / denominator) * 100);
  return `${numerator} of ${denominator} (${pct}%)`;
}

/** Ordered, human-labeled view over `RollupAFeatureAdoptionPayload` — every
 *  key in the payload has a row here, so a TS error (not a silent drop) is
 *  the failure mode if a future feature is added upstream and forgotten here. */
const FEATURE_ADOPTION_ROWS: ReadonlyArray<{
  key: keyof Omit<RollupAFeatureAdoptionPayload, 'generatedAt'>;
  label: string;
}> = [
  { key: 'qualifiers', label: 'Qualifiers' },
  { key: 'events', label: 'Calendar events' },
  { key: 'tasks', label: 'Tasks' },
  { key: 'announcements', label: 'Announcements' },
  { key: 'messages', label: 'Messages' },
  { key: 'documents', label: 'Documents' },
  { key: 'travel', label: 'Travel itineraries' },
];

// Dateline rule — replaces the retired border-l-2 "key panel" left-edge
// stripe. Chrome, not a status signal: a helm-green h-[2px] w-7 rounded-full
// rule above the card title.
function KeyPanelRule() {
  return <span aria-hidden className="mb-3 block h-[2px] w-7 rounded-full bg-accent-500" />;
}

async function GolfBody() {
  const [tab, featureHealth, usersTab, errorsTab] = await Promise.all([
    fetchGolfTab(),
    fetchFeatureHealth(),
    fetchUsersTab({ sport: 'golf' }),
    // Same scope as the Incidents page these tiles link to (src/lib/admin/bridge-scope.ts).
    fetchErrorsTab({ sport: 'golf', windowHours: 168, scope: BRIDGE_UI_SCOPE }),
  ]);
  const r = tab.rollup.rounds;
  const ch = tab.rollup.coachhelm;
  const u = tab.rollup.users;
  const adoption = tab.rollup.featureAdoption;

  const roundsTrend = r.roundsByWeek.map((w) => ({ x: w.week, y: w.count }));

  // OWNER DECISION: keep demo/test data in the platform counts above, but
  // disclose it honestly rather than silently. `allRoundsMinimal` is bounded
  // to the last 12 weeks and already loaded by fetchGolfTab (rollup-a.ts) —
  // filtering it here is free, so this doesn't need a separate query, unlike
  // baseball's name-based detector (baseball.ts has no id list to filter by).
  const ago7dIso = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const demoRoundsThisWeek = tab.rollup.allRoundsMinimal.filter(
    (round) => round.team_id != null && DEMO_TEAM_IDS.has(round.team_id) && round.created_at >= ago7dIso,
  ).length;

  // Feature health cross-link (golf half) — same summarizeFeatureHealth()
  // pattern as admin/baseball/page.tsx, filtered to app='golfhelm'.
  const golfFeatureHealth = summarizeFeatureHealth(
    {
      features: featureHealth.features.filter((f) => f.app === 'golfhelm'),
      generatedAt: featureHealth.generatedAt,
      degraded: featureHealth.degraded,
    },
    new Date(),
  );

  // New-user signup cohorts, oldest → newest (cohortWeeks.w4 = 28→21d ago,
  // ...w1 = most recent 7 days) — read left-to-right as a timeline.
  const cohortRows: { label: string; count: number }[] = [
    { label: '28–21d ago', count: u.cohortWeeks.w4.length },
    { label: '21–14d ago', count: u.cohortWeeks.w3.length },
    { label: '14–7d ago', count: u.cohortWeeks.w2.length },
    { label: 'Last 7d', count: u.cohortWeeks.w1.length },
  ];

  // Golf half of the baseball parity gap (bridge-tab-audit-p0p1 golf
  // Finding 2) — TeamCommandCard mosaic + PlayerWatchlist + error-trace
  // quick-links, sourced from fetchUsersTab (same rich per-player rows
  // baseball's page already renders), filtered to sport='golf'.
  const golfTeams = usersTab.teams.filter((team) => team.sport === 'golf');
  const golfPlayers = golfTeams.flatMap((team) => team.players);
  const watchlist = golfPlayers
    .filter((player) => player.errors7d > 0 || player.activity30d === 0 || player.profileQuality !== 'complete')
    .sort((a, b) => {
      if (a.errors7d !== b.errors7d) return b.errors7d - a.errors7d;
      if (a.profileQuality !== b.profileQuality) return a.profileQuality === 'missing' ? -1 : 1;
      return a.activity30d - b.activity30d;
    })
    .slice(0, 12);
  const topGolfTeams = [...golfTeams]
    .sort((a, b) => {
      if (a.attentionPlayers !== b.attentionPlayers) return b.attentionPlayers - a.attentionPlayers;
      if (a.errors7d !== b.errors7d) return b.errors7d - a.errors7d;
      return b.playerCount - a.playerCount;
    })
    .slice(0, 6);

  return (
    <div className="space-y-6">
      <InlineNotice tone="warning" title={`Includes ${DEMO_TEAM_IDS.size} demo teams`}>
        {demoRoundsThisWeek} of {r.roundsThisWeek} rounds this week come from seed/demo teams — the counts on this
        page are real, they just aren&rsquo;t all live customers yet.
      </InlineNotice>

      {/* Activity pulse */}
      <section className="space-y-4">
        <SectionLabel>Activity pulse</SectionLabel>
        <StatStrip count={7} columns={4} mdColumns={4} ariaLabel="Activity pulse KPIs">
          <KpiTile
            label="Rounds this week"
            value={r.roundsThisWeek}
            delta={honestRoundsDelta(r.roundsByWeek, r.roundsThisWeek, r.roundsLastWeek)}
            href="/admin/golf"
            trendData={r.roundsByWeek.slice(-8).map((w) => w.count)}
          />
          <KpiTile label="Rounds today" value={r.roundsToday} href="/admin/golf" />
          <KpiTile
            label="Insights this week"
            value={ch.insightsThisWeek}
            href="/admin/golf"
            trendData={ch.insightsByWeek.slice(-8).map((w) => w.count)}
          />
          <KpiTile
            label="Insight failures 7d"
            value={ch.insightsFailed7d}
            href="/admin/errors?sport=golf"
            tone={ch.insightsFailed7d > 0 ? 'warning' : 'neutral'}
            goodDirection="down"
          />
          {/* DAU/WAU/MAU — computed by get_admin_rounds_rollup alongside
              roundsThisWeek/roundsToday above but never rendered until now
              (bridge-golf-rollup-wiring Finding 2). */}
          <KpiTile label="Active users 24h (DAU)" value={r.activeUsers24h} href="/admin/users?sport=golf" />
          <KpiTile label="Active users 7d (WAU)" value={r.activeUsers7d} href="/admin/users?sport=golf" />
          <KpiTile label="Active users 30d (MAU)" value={r.activeUsers30d} href="/admin/users?sport=golf" />
        </StatStrip>
        {/* No valueFormatter on TrendChart: functions can't cross the RSC boundary
            from this server component, and the data is already integer counts. */}
        {roundsTrend.length > 0 ? (
          <TrendChart title="Rounds per week (12w)" data={roundsTrend} height={180} />
        ) : (
          <PanelNoData
            label="No round history yet"
            description="The 12-week rounds trend appears once teams start logging rounds."
          />
        )}
      </section>

      {/* Activation & adoption — onboarding funnel, weekly signup cohorts,
          and per-feature usage were all computed by fetchAdminRollupA()
          (RollupAUsersPayload / RollupAFeatureAdoptionPayload) and silently
          discarded before this fix (bridge-golf-rollup-wiring Finding 1). */}
      <Surface padding="sm">
        <SectionLabel>Activation &amp; adoption</SectionLabel>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-widest text-warm-500">
              Onboarding
            </h3>
            <ul className="divide-y divide-warm-200/60 text-sm">
              <li className="flex items-center justify-between gap-3 py-2">
                <span className="min-w-0 text-warm-700">Coaches onboarded</span>
                <span className="shrink-0 whitespace-nowrap font-fw-mono text-xs tabular-nums text-warm-600">
                  {ratioLabel(u.coachesOnboarded, u.totalCoaches) ?? 'no coaches yet'}
                </span>
              </li>
              <li className="flex items-center justify-between gap-3 py-2">
                <span className="min-w-0 text-warm-700">Players onboarded</span>
                <span className="shrink-0 whitespace-nowrap font-fw-mono text-xs tabular-nums text-warm-600">
                  {ratioLabel(u.playersOnboarded, u.totalPlayers) ?? 'no players yet'}
                </span>
              </li>
              <li className="flex items-center justify-between gap-3 py-2">
                <span className="text-warm-700">Players pending onboarding</span>
                <span className="font-fw-mono text-xs font-semibold tabular-nums text-warm-900">
                  {u.playersPending}
                </span>
              </li>
              <li className="flex items-center justify-between gap-3 py-2">
                <span className="text-warm-700">Active teams</span>
                <span className="font-fw-mono text-xs font-semibold tabular-nums text-warm-900">
                  {u.activeTeamCount}
                </span>
              </li>
            </ul>
          </div>
          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-widest text-warm-500">
              New user cohorts (last 4 weeks)
            </h3>
            <ul className="divide-y divide-warm-200/60 text-sm">
              {cohortRows.map((row) => (
                <li key={row.label} className="flex items-center justify-between gap-3 py-2">
                  <span className="text-warm-700">{row.label}</span>
                  <span className="font-fw-mono text-xs font-semibold tabular-nums text-warm-900">
                    {row.count}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-4">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-widest text-warm-500">
            Feature adoption (all-time / 30d)
          </h3>
          <ul className="grid gap-x-6 gap-y-1 divide-y divide-warm-200/60 text-sm sm:grid-cols-2 sm:divide-y-0">
            {FEATURE_ADOPTION_ROWS.map(({ key, label }) => {
              const pair: FeatureCountPair = adoption[key];
              return (
                <li key={key} className="flex items-center justify-between gap-3 py-2 sm:border-b sm:border-warm-200/60">
                  <span className="min-w-0 flex-1 text-warm-700">{label}</span>
                  <span className="shrink-0 whitespace-nowrap font-fw-mono text-xs tabular-nums text-warm-600">
                    <span className="font-semibold text-warm-900">{pair.total}</span> total ·{' '}
                    {pair.last30d} in 30d
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </Surface>

      <div className="grid gap-4 md:grid-cols-2">
        {/* Lift Lab — cross-sport strength program, golf half (baseball's
            counterpart lives in admin/baseball/page.tsx). */}
        <Surface padding="sm">
          <SectionLabel>Lift Lab</SectionLabel>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <StatTile label="Sessions 30d" value={tab.liftLab.sessions30d} tone="neutral" mono />
            <StatTile label="Active athletes 30d" value={tab.liftLab.activeAthletes30d} tone="neutral" mono />
          </div>
          {/* helm_lifting_sessions has never had a sport='golf' row (measured
              2026-09) — this card is honestly zero, not broken. Caveat rather
              than a bare 0/0 that reads as an outage. */}
          <p className="mt-3 text-xs text-warm-500">
            No golf Lift Lab sessions logged yet — see the full cross-sport picture at{' '}
            <Link href="/admin/lifting" className="text-accent-700 underline">
              /admin/lifting →
            </Link>
          </p>
        </Surface>

        {/* Feature health cross-link — GolfHelm slice of the platform-wide
            board, filtered by app='golfhelm' (feature-registry.ts). */}
        <Surface padding="sm">
          <SectionLabel>Feature health</SectionLabel>
          <div className="mt-3">
            <FeatureHealthRollup summary={golfFeatureHealth} />
          </div>
          <p className="mt-3 text-xs text-warm-500">
            GolfHelm features only — full cross-sport board lives at{' '}
            <Link href="/admin/health" className="text-accent-700 underline">
              /admin/health →
            </Link>
          </p>
        </Surface>
      </div>

      {/* Teams health */}
      <Surface padding="sm">
        <SectionLabel>Teams health</SectionLabel>
        <div className="mt-3">
          {tab.teams.length === 0 ? (
            <PanelNoData label="No golf teams yet" description="Teams appear here once a coach creates one." />
          ) : (
            <TeamHealthTable teams={tab.teams} />
          )}
        </div>
        {/* The attribution rule is reference detail, not something to re-read
            on every visit — a Details disclosure keeps it one tap away without
            pushing the team cards below it down a phone screen. */}
        <DetailsDisclosure className="mt-2">
          <p>
            Errors 7d counts an incident for a team when{' '}
            <span className="font-fw-mono">admin_events.team_id</span> matches <em>or</em> the event&rsquo;s{' '}
            <span className="font-fw-mono">user_id</span> is on that team&rsquo;s active roster or coaching
            staff. A 0 here is a real 0. Someone on two teams credits the same incident to both — there is no
            field saying which team they were acting for, and picking one would under-report the other.
          </p>
        </DetailsDisclosure>
      </Surface>

      {/* Team command map + watchlist + error-trace hooks — golf's parity
          counterpart to admin/baseball/page.tsx's identical section, sourced
          from fetchUsersTab so player-level drill-down works the same way
          on both sport tabs (bridge-tab-audit-p0p1 golf Finding 2). */}
      <section className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
        <div className="grid gap-4 lg:grid-cols-2">
          {topGolfTeams.length === 0 ? (
            <Surface padding="sm">
              <PanelNoData label="No team cards yet" description="Team cards appear when golf teams have roster membership." />
            </Surface>
          ) : (
            topGolfTeams.map((team) => (
              <TeamCommandCard key={team.teamId} team={team} teamHref={`/admin/users?team=${team.teamId}`} />
            ))
          )}
        </div>

        <div className="space-y-4">
          <PlayerWatchlist players={watchlist} title="Player-by-player watchlist" />
          <AskRequestsPanel />
          <Surface padding="sm">
            <SectionLabel>Error trace hooks</SectionLabel>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <StatTile label="Clubhouse incidents 7d" value={errorsTab.counts.actionableGroups} tone="neutral" mono goodDirection="down" />
              <StatTile label="Clubhouse RLS denials 24h" value={errorsTab.rlsDenials24h} tone="neutral" mono goodDirection="down" />
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link
                href="/admin/errors?sport=golf&window=168"
                className="inline-flex min-h-11 items-center gap-2 rounded-full border border-warm-200 bg-surface-sunken px-4 py-2 text-xs font-medium text-warm-800 hover:bg-surface"
              >
                <RadioTower size={14} aria-hidden />
                Open golf errors
              </Link>
              <Link
                href="/admin/users?sport=golf&attention=watch"
                className="inline-flex min-h-11 items-center gap-2 rounded-full border border-warm-200 bg-surface-sunken px-4 py-2 text-xs font-medium text-warm-800 hover:bg-surface"
              >
                <Activity size={14} aria-hidden />
                Open launch watchlist
              </Link>
            </div>
          </Surface>
        </div>
      </section>

      {/* CoachHelm engine health — key panel: the AI engine that makes
          CoachHelm worth paying for, so it earns the same 2px green left
          edge as the overview's Feature health rollup. */}
      <Surface padding="sm">
        <KeyPanelRule />
        <SectionLabel>CoachHelm engine health</SectionLabel>
        <p className="mt-2 text-sm text-warm-700">
          Last insight generated:{' '}
          <span className="font-fw-mono text-warm-900">
            {ch.lastInsightAt ? <LocalTime iso={ch.lastInsightAt} variant="datetime" fallback="never" /> : 'never'}
          </span>
        </p>
        <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatTile label="Predictions 30d" value={ch.predictions30d} tone="neutral" mono />
          <StatTile label="Patterns 30d" value={ch.patterns30d} tone="neutral" mono />
          <StatTile label="Reviews this week" value={ch.reviewsThisWeek} tone="neutral" mono />
          <StatTile label="Coach philosophies set" value={ch.coachPhilosophyCount} tone="neutral" mono />
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-widest text-warm-500">
              Insight effectiveness
            </h3>
            {ch.insightEffectiveness.length === 0 ? (
              <PanelNoData
                label="Not enough outcomes yet"
                description="Effectiveness needs acted-on insights with a tracked outcome — sparse here is expected while CoachHelm is new, not broken."
              />
            ) : (
              <ul className="divide-y divide-warm-200/60 text-sm">
                {ch.insightEffectiveness.map((row) => (
                  <li key={row.insight_type} className="flex items-center justify-between gap-3 py-2">
                    <span className="min-w-0 flex-1 truncate text-warm-800">{row.insight_type}</span>
                    <span className="shrink-0 whitespace-nowrap font-fw-mono text-xs tabular-nums text-warm-600">
                      {row.effectiveness_score != null
                        ? new Intl.NumberFormat(undefined, PERCENT_FORMAT).format(row.effectiveness_score)
                        : '—'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-widest text-warm-500">
              Model performance
            </h3>
            {ch.modelPerformance.length === 0 ? (
              <PanelNoData
                label="No model performance rows yet"
                description="Accuracy/calibration populate once a prediction model has resolved outcomes to score against."
              />
            ) : (
              <ul className="divide-y divide-warm-200/60 text-sm">
                {ch.modelPerformance.map((row) => (
                  <li key={row.model_type} className="flex items-center justify-between gap-3 py-2">
                    <span className="min-w-0 flex-1 truncate text-warm-800">{row.model_type}</span>
                    <span className="shrink-0 whitespace-nowrap font-fw-mono text-xs tabular-nums text-warm-600">
                      {row.accuracy_rate != null
                        ? new Intl.NumberFormat(undefined, PERCENT_FORMAT).format(row.accuracy_rate)
                        : '—'}{' '}
                      · {row.predictions_made ?? 0} predictions
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </Surface>

      <div className="grid gap-4 md:grid-cols-2">
        {/* AI / LLM spend */}
        <Surface padding="sm">
          <SectionLabel>AI / LLM spend (30d)</SectionLabel>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <StatTile label="Spend 30d" value={tab.llm.cost30d} format={USD_FORMAT} tone="neutral" mono />
            <StatTile label="Calls 30d" value={tab.llm.calls30d} tone="neutral" mono />
            <StatTile
              label="Budget remaining today"
              value={tab.llm.budgetRemaining ?? undefined}
              starved={tab.llm.budgetRemaining === null}
              starvedTitle="No budget rows today"
              starvedDescription="No coach has an LLM budget row for today yet — this table tracks per-coach, per-day spend caps."
              format={USD_FORMAT}
              tone="neutral"
              mono
            />
          </div>
        </Surface>

        {/* Demo & leads — id="demo" is a real anchor: the V2 activity feed
            (src/lib/admin/data/activity.ts) links demo_session items here
            via `/admin/golf#demo`. */}
        <Surface padding="sm" id="demo">
          <SectionLabel>Demo &amp; leads</SectionLabel>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <StatTile label="Demo sessions 30d" value={tab.demos.demoSessions30d} tone="neutral" mono />
            <StatTile label="Inbound requests" value={tab.demos.demoRequests} tone="neutral" mono />
          </div>
          <p className="mt-3 text-xs text-warm-500">
            Outreach and pipeline management live in the CRM —{' '}
            <a href="/golf/admin/crm" className="text-accent-700 underline">
              open CRM →
            </a>
          </p>
        </Surface>
      </div>

      {/* Tracer link-out. This card promised the write fixes for "W14" long
          after they shipped: bridgeFixRoundData (src/app/admin/actions/
          golf-tracer.ts:48) is wired to real buttons in TracerRoundDiagnostic
          and StuckRoundsPanel. A console that understates its own powers sends
          an operator to psql for work it can already do safely. */}
      <Surface as={Link} href="/admin/golf/tracer" interactive padding="sm" className="block">
        <p className="text-sm font-medium text-accent-700">Tracer data-quality suite →</p>
        <p className="text-xs text-warm-500">
          Player round data quality, stuck rounds and recent incidents — with the fixes attached:
          recalculate totals, GIR or strokes gained, refresh the player stats cache, or resolve a
          stuck round.
        </p>
      </Surface>
    </div>
  );
}

export default async function GolfAdminPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireSuperAdmin();
  const params = (await searchParams) ?? {};
  const view = parseView('/admin/golf', params.view);

  return (
    <div className="space-y-6">
      <AutoRefresh />
      <TabHeader title="Golf" />
      <ViewRail
        host="/admin/golf"
        active={view}
        ariaLabel="Golf view"
        searchParams={params}
        labels={{ production: 'Production', journey: 'Journey', qualifiers: 'Qualifiers' }}
        descriptions={{
          production: 'Live GolfHelm signals — teams, features, AI, releases.',
          journey: 'Login → round → autosave → submit → stats, with incidents per stage.',
          qualifiers: 'Every qualifier business rule, checked against live rows — listed whether it is violated or not.',
        }}
      />
      <PanelBoundary title="Golf" skeleton={<PanelPageSkeleton rows={8} />}>
        {renderView(view)}
      </PanelBoundary>
    </div>
  );
}

/** One branch per registered view — see `src/lib/admin/views.ts`. */
function renderView(view: AdminViewOf<'/admin/golf'>) {
  switch (view) {
    case 'production':
      return <GolfBody />;
    case 'journey':
      return <GolfJourneyView />;
    case 'qualifiers':
      return <QualifiersView />;
  }
}
