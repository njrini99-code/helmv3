/**
 * Pure grouping, scoring, and dedupe logic for the CoachHelm Triage Desk.
 *
 * NO `'use server'` here on purpose — every rule below is a plain function of
 * its inputs (no Supabase, no auth, no Date.now() unless passed explicitly)
 * so it is unit-testable without a DB. `src/app/golf/actions/signal-groups.ts`
 * is the only caller: it fetches `golf_coach_insights` + `golf_patterns_v2`
 * rows, maps them to `GroupedSignal`, and hands the array to `groupSignals`.
 */

export type SignalSeverity = 'urgent' | 'high' | 'medium' | 'low';

export interface GroupedSignal {
  id: string;
  /**
   * `insight` / `pattern` are real detected rows with a database id.
   * `team_synthesis` is a DERIVED roster roll-up minted by
   * `synthesizeTeamSignals` — it has no row behind it, its `id` is a synthetic
   * `team:<metric>`, and its `strokeImpact` is the SUM of per-player leaks that
   * are already present in the same list. Anything that AGGREGATES must skip
   * it or it double-counts; anything that ACTS on a signal must skip it or it
   * will call the server with an id that does not exist.
   */
  kind: 'insight' | 'pattern' | 'team_synthesis';
  category: string;
  severity: SignalSeverity;
  title: string;
  claim: string;
  ageDays: number;
  status: string;
  strokeImpact: number | null;
  playerId: string | null;
  supersededCount: number;
  /**
   * The insight's `evidence` JSON, so the Triage Desk can show the SAME
   * sample/window/benchmark block every other insight surface shows. Untyped
   * here on purpose: this module is the frozen grouping contract and must not
   * depend on the render layer's `InsightEvidence` shape. `null` for patterns,
   * which have no evidence blob, and for v2-era insights minted before it.
   */
  evidence?: unknown | null;
}

export interface SignalGroup {
  playerId: string | null;
  playerName: string;
  attentionScore: number;
  worstSeverity: SignalSeverity;
  signals: GroupedSignal[];
}

// ---------------------------------------------------------------------------
// Severity mapping
// ---------------------------------------------------------------------------

/** Worst-first order — drives both a group's `worstSeverity` derivation and
 *  the within-group signal sort. */
export const SEVERITY_ORDER: readonly SignalSeverity[] = ['urgent', 'high', 'medium', 'low'];

const SEVERITY_WEIGHT: Record<SignalSeverity, number> = {
  urgent: 4,
  high: 3,
  medium: 2,
  low: 1,
};

/**
 * Pull a signal's per-round stroke impact off a raw insight row.
 *
 * `signal-groups.ts` used to read `metadata.strokes_impact`. The generators
 * write it to `evidence`. Measured against production 2026-08-18, of the 501
 * ACTIVE insights: `evidence` carries it on 501 and `metadata` on 0 — so the
 * desk saw `null` for every insight, which silently blanked the stroke readout
 * in `SignalDossier` and dropped every insight out of `TeamSignalSummary`'s
 * "estimated impact" total.
 *
 * `metadata` is kept as a fallback rather than deleted: it costs one branch and
 * covers any historical or externally-written row that did store it there.
 *
 * Returns NULL, never 0, when the value is absent or non-numeric. Zero is a
 * real reading — "this leak costs nothing per round" — and must not be
 * confused with "we do not know".
 */
export function readStrokeImpact(row: {
  evidence?: unknown;
  metadata?: unknown;
}): number | null {
  for (const blob of [row.evidence, row.metadata]) {
    if (!blob || typeof blob !== 'object') continue;
    const raw = (blob as Record<string, unknown>).strokes_impact;
    if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  }
  return null;
}

/** `golf_coach_insights.priority` -> `SignalSeverity`. Mirrors
 *  `mapPriorityToLevel` in alerts.ts / getAlertCounts's bucketing so Triage
 *  Desk severity never disagrees with the alert badge: `urgent` and `high`
 *  both read top-tier, unrecognized/null falls to `low`. */
export function severityFromInsightPriority(priority: string | null | undefined): SignalSeverity {
  switch (priority) {
    case 'urgent':
      return 'urgent';
    case 'high':
      return 'high';
    case 'medium':
      return 'medium';
    default:
      return 'low';
  }
}

/** `golf_patterns_v2.severity` -> `SignalSeverity`. Patterns use their own
 *  low/medium/high/critical scale (see `golf_patterns_v2_severity_check`);
 *  `critical` is the pattern-side equivalent of the insight side's `urgent`. */
export function severityFromPatternSeverity(severity: string | null | undefined): SignalSeverity {
  switch (severity) {
    case 'critical':
      return 'urgent';
    case 'high':
      return 'high';
    case 'medium':
      return 'medium';
    default:
      return 'low';
  }
}

// ---------------------------------------------------------------------------
// Age
// ---------------------------------------------------------------------------

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole days between `createdAt` and `now` (defaults to the real clock).
 *  Clamped to >= 0; an unparseable/missing timestamp falls back to 0 rather
 *  than NaN so a malformed row can never poison a Math.max/sort downstream. */
export function ageDaysFromCreatedAt(createdAt: string | null | undefined, now: Date = new Date()): number {
  if (!createdAt) return 0;
  const created = new Date(createdAt).getTime();
  if (!Number.isFinite(created)) return 0;
  return Math.max(0, Math.floor((now.getTime() - created) / DAY_MS));
}

// ---------------------------------------------------------------------------
// Dedupe
// ---------------------------------------------------------------------------

/** The metric a signal measures: `evidence.metric` when the row carries one,
 *  else `category` (patterns and v2-era rows have no evidence metric). */
function metricKeyOf(signal: GroupedSignal): string {
  const ev = signal.evidence;
  if (ev && typeof ev === 'object') {
    const metric = (ev as Record<string, unknown>).metric;
    if (typeof metric === 'string' && metric.length > 0) return metric;
  }
  return signal.category;
}

/** Same player + same METRIC is the same underlying issue restated.
 *
 *  This keyed on player + `category` until the 2026-09 accuracy audit: 520
 *  visible insights collapsed to 224 cards although 518 of the 520 were
 *  distinct metrics, so a player's four putting leaks showed as one card and
 *  33% of the rows carrying a measured impact were folded out of sight. */
function dedupeKey(signal: GroupedSignal): string {
  return `${signal.playerId ?? 'team'}::${metricKeyOf(signal)}`;
}

/** Larger |strokeImpact| first; a known impact beats an unknown one; on a tie
 *  the newer row (smaller `ageDays`) wins. */
function keepFirst(a: GroupedSignal, b: GroupedSignal): number {
  const aImpact = a.strokeImpact === null || !Number.isFinite(a.strokeImpact) ? null : Math.abs(a.strokeImpact);
  const bImpact = b.strokeImpact === null || !Number.isFinite(b.strokeImpact) ? null : Math.abs(b.strokeImpact);
  if (aImpact !== null && bImpact !== null && aImpact !== bImpact) return bImpact - aImpact;
  if (aImpact !== null && bImpact === null) return -1;
  if (aImpact === null && bImpact !== null) return 1;
  return a.ageDays - b.ageDays;
}

/**
 * Collapses signals that restate the same player+metric issue down to the
 * row with the LARGEST measured leak (newest on a tie), folding the rest into
 * `supersededCount`. It used to keep the newest row, but `ageDays` comes from
 * a `created_at` frozen at first detection, so in 34 of 224 audited groups the
 * kept card showed a smaller leak than its group held. Starts each collapse
 * from the kept signal's OWN `supersededCount` so re-collapsing an
 * already-collapsed list accumulates instead of resetting.
 */
export function collapseDuplicates(signals: GroupedSignal[]): GroupedSignal[] {
  const ordered = [...signals].sort(keepFirst);
  const byKey = new Map<string, GroupedSignal>();

  for (const signal of ordered) {
    const key = dedupeKey(signal);
    const kept = byKey.get(key);
    if (!kept) {
      byKey.set(key, { ...signal });
      continue;
    }
    kept.supersededCount += 1 + signal.supersededCount;
  }

  return Array.from(byKey.values());
}

// ---------------------------------------------------------------------------
// Scoring
// ---------------------------------------------------------------------------

/**
 * NEUTRALISED — every signal scores the same recency term, on purpose.
 *
 * This awarded +3/+2/+1 for `ageDays` ≤1/≤3/≤7, and `ageDays` comes from
 * `golf_coach_insights.created_at`. Insights upsert by `signature`, so
 * `created_at` is the INSERT-batch date and never moves — 68% of live rows are
 * June-born. The effect was the exact inverse of the intent: a genuinely fresh
 * insight, recomputed this morning into a June-born row, scored **zero**
 * recency bonus, while nothing could ever score above zero because no row is
 * younger than its batch. Freshness wasn't merely ignored in `attentionScore`;
 * it was unreachable.
 *
 * NOT re-pointed at `updated_at`: a trigger bumps that column on any write,
 * including dismissal and acknowledgement, so it would rank an insight highest
 * because a coach just dismissed it.
 *
 * A uniform 0 is truthful; +3 for an insert batch is not. Restore a real bonus
 * when `content_generated_at` exists and pass THAT through as `ageDays`.
 */
function recencyBonus(_ageDays: number): number {
  return 0;
}

/**
 * attentionScore = (worst-severity weight x 1000) + signal count (capped at
 * 999) + the freshest signal's recency bonus. Severity-first: volume only
 * orders players within the same worst severity. It was weight x 3 + count,
 * so four extra signals could lift a `high` player over an `urgent` one. A pure function of a group's severity +
 * signal list, callable while assembling a `SignalGroup` (as `groupSignals`
 * does) or re-derived later, e.g. to re-rank after a client-side dismiss.
 */
export function attentionScore(group: Pick<SignalGroup, 'worstSeverity' | 'signals'>): number {
  const severityComponent = SEVERITY_WEIGHT[group.worstSeverity] * 1000;
  const volumeComponent = Math.min(group.signals.length, 999);
  const recencyComponent = group.signals.reduce((best, s) => Math.max(best, recencyBonus(s.ageDays)), 0);
  return severityComponent + volumeComponent + recencyComponent;
}

function worstSeverityOf(signals: readonly GroupedSignal[]): SignalSeverity {
  for (const level of SEVERITY_ORDER) {
    if (signals.some((s) => s.severity === level)) return level;
  }
  return 'low';
}

// ---------------------------------------------------------------------------
// Grouping
// ---------------------------------------------------------------------------

/**
 * Collapses duplicates, buckets by player, and orders the result:
 *  - the `playerId: null` "Team" bucket (signals with no single-player
 *    attribution) is ALWAYS pinned first when present;
 *  - every player group is then ordered by `attentionScore` descending,
 *    ties broken alphabetically by player name so the order is deterministic;
 *  - signals inside a group are ordered worst-severity-first, then
 *    freshest-first.
 */
export function groupSignals(signals: GroupedSignal[], playerNames: Record<string, string>): SignalGroup[] {
  const collapsed = collapseDuplicates(signals);

  const byPlayer = new Map<string, GroupedSignal[]>();
  for (const signal of collapsed) {
    const key = signal.playerId ?? '__team__';
    const bucket = byPlayer.get(key);
    if (bucket) {
      bucket.push(signal);
    } else {
      byPlayer.set(key, [signal]);
    }
  }

  const groups: SignalGroup[] = Array.from(byPlayer.entries()).map(([key, bucketSignals]) => {
    const signalsSorted = [...bucketSignals].sort((a, b) => {
      const severityDelta = SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity);
      if (severityDelta !== 0) return severityDelta;

      // Within a band: MOST RECOVERABLE first. This used to be `a.ageDays -
      // b.ageDays` — freshest first — while `strokeImpact` sat unread on every
      // signal. `ageDays` derives from `created_at`, which is frozen at first
      // detection (insights upsert on `signature`), so the list was ordered by
      // "when we first ever noticed this" and a 2-stroke leak could never climb
      // above a 0.1-stroke one that happened to be spotted more recently.
      //
      // Magnitude, because a leak is material in either direction. A KNOWN
      // impact outranks an unknown one; two unknowns keep the old
      // freshest-first behaviour rather than tying arbitrarily.
      const aImpact = a.strokeImpact === null ? null : Math.abs(a.strokeImpact);
      const bImpact = b.strokeImpact === null ? null : Math.abs(b.strokeImpact);
      if (aImpact !== null && bImpact !== null && aImpact !== bImpact) return bImpact - aImpact;
      if (aImpact !== null && bImpact === null) return -1;
      if (aImpact === null && bImpact !== null) return 1;
      return a.ageDays - b.ageDays;
    });
    const worstSeverity = worstSeverityOf(signalsSorted);
    const playerId = key === '__team__' ? null : key;
    const playerName = playerId ? playerNames[playerId] ?? 'Unknown Player' : 'Team';

    return {
      playerId,
      playerName,
      worstSeverity,
      signals: signalsSorted,
      attentionScore: attentionScore({ worstSeverity, signals: signalsSorted }),
    };
  });

  return groups.sort((a, b) => {
    if (a.playerId === null) return -1;
    if (b.playerId === null) return 1;
    return b.attentionScore - a.attentionScore || a.playerName.localeCompare(b.playerName);
  });
}

// ---------------------------------------------------------------------------
// Supersede-on-scan selection (its caller, alerts.ts generateAlerts, was removed 2026-12-10)
// ---------------------------------------------------------------------------

/** Lifecycle states a fresh scan is allowed to retire. Deliberately excludes
 *  `resolved` (the coach already closed it out — a fresh scan restating the
 *  same category is a NEW occurrence, not a re-detection to fold silently
 *  into history) and `archived` (already retired). Matches the dual-axis
 *  contract in `src/lib/coachhelm/v3/insight-visibility.ts`: superseding only
 *  ever moves `lifecycle_state`, never the coach's `status` axis. */
const OPEN_LIFECYCLE_STATES = new Set(['tentative', 'detected', 'matured', 'addressed']);

export interface SupersedeCandidate {
  id: string;
  playerId: string | null;
  category: string | null;
  lifecycleState: string | null;
}

export interface FreshScanSignal {
  playerId: string | null;
  category: string | null;
}

/**
 * Selects which prior, still-open insights a batch of freshly-generated scan
 * rows makes stale: same player, same category, and not already
 * resolved/archived. Pure — the caller (formerly `generateAlerts` in alerts.ts)
 * fetches the candidates and the fresh rows, calls this, and archives
 * whatever ids come back.
 */
export function selectSuperseded(
  priorInsights: readonly SupersedeCandidate[],
  freshSignals: readonly FreshScanSignal[],
): string[] {
  const freshKeys = new Set(
    freshSignals
      .filter((s) => !!s.playerId && !!s.category)
      .map((s) => `${s.playerId}::${s.category}`),
  );
  if (freshKeys.size === 0) return [];

  return priorInsights
    .filter((prior) => {
      if (!prior.playerId || !prior.category) return false;
      if (!OPEN_LIFECYCLE_STATES.has(prior.lifecycleState ?? 'detected')) return false;
      return freshKeys.has(`${prior.playerId}::${prior.category}`);
    })
    .map((prior) => prior.id);
}
