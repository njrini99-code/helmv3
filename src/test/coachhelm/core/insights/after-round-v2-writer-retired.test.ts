import { describe, expect, it, vi, beforeEach } from 'vitest';

/**
 * The after-round path writes no v2 rows (retired 2026-12-10).
 *
 * `triggerPlayerInsightsAfterRoundImpl` (src/app/golf/actions/insights-coachhelm.ts)
 * used to turn `analysis.insights` and the mined high-impact patterns into
 * `metadata.v2_engine=true` rows that no screen reads, age them to
 * status='dismissed' after 3 days (so they surfaced in the coach file's
 * dismissed/Undo list as dismissals the coach never made), and push the coach
 * a count of those hidden rows.
 *
 * This file replaces the P1 B3 aging-sweep test (aging-sweep-status.test.ts),
 * which pinned that the sweep wrote 'dismissed' rather than 'resolved'. The
 * sweep itself is gone now, so that assertion was rewritten to the opposite:
 * an aged v2 row is left exactly as it was. The other P1 B3 guarantee (a
 * genuinely resolved row is never touched) still holds and is still pinned.
 *
 * Drives the REAL bridge (the production entrypoint for post-round submission,
 * the roster-sweep cron and the coach's Recheck), with a local fake admin
 * client that evaluates the filters it is given, including the visibility
 * contract (`V3_ENGINE_FILTER`, visible lifecycle states, not dismissed).
 */

type Row = Record<string, unknown>;

function containsMatch(row: Row, col: string, value: Record<string, unknown>): boolean {
  const target = row[col];
  if (!target || typeof target !== 'object') return false;
  return Object.entries(value).every(([k, v]) => (target as Row)[k] === v);
}

/** `metadata->>first_visible_at` → row.metadata.first_visible_at; plain columns pass through. */
function readCol(row: Row, col: string): unknown {
  const m = /^(\w+)->>(\w+)$/.exec(col);
  if (!m) return row[col];
  const obj = row[m[1]!];
  return obj && typeof obj === 'object' ? (obj as Row)[m[2]!] : undefined;
}

/** PostgREST `or` for the two operators the visibility filter uses (`eq`, prefix `like`). */
function orMatch(row: Row, expr: string): boolean {
  return expr.split(',').some((part) => {
    const [col, op, ...rest] = part.split('.');
    const val = rest.join('.');
    if (op === 'eq') return String(row[col!]) === val;
    if (op === 'like') return typeof row[col!] === 'string' && (row[col!] as string).startsWith(val.replace(/%$/, ''));
    throw new Error(`fake or(): unsupported operator ${op}`);
  });
}

function makeFakeAdminClient(tables: Record<string, Row[]>) {
  function queryBuilder(table: string, head: boolean) {
    const filters: Array<(row: Row) => boolean> = [];
    let limitN: number | undefined;
    const matched = () => (tables[table] ?? []).filter((r) => filters.every((f) => f(r)));
    const builder = {
      select: () => builder,
      eq: (col: string, val: unknown) => (filters.push((row) => readCol(row, col) === val), builder),
      neq: (col: string, val: unknown) => (filters.push((row) => readCol(row, col) !== val), builder),
      in: (col: string, vals: readonly unknown[]) => (filters.push((row) => vals.includes(readCol(row, col))), builder),
      not: (col: string, op: string, val: unknown) => {
        if (op !== 'is' || val !== null) throw new Error('fake not(): only is null');
        filters.push((row) => readCol(row, col) !== null && readCol(row, col) !== undefined);
        return builder;
      },
      gte: (col: string, val: string) => (filters.push((row) => typeof readCol(row, col) === 'string' && (readCol(row, col) as string) >= val), builder),
      lt: (col: string, val: string) => (filters.push((row) => (readCol(row, col) as string) < val), builder),
      or: (expr: string) => (filters.push((row) => orMatch(row, expr)), builder),
      contains: (col: string, val: Record<string, unknown>) => (filters.push((row) => containsMatch(row, col, val)), builder),
      order: () => builder,
      limit: (n: number) => ((limitN = n), builder),
      async single() {
        const rows = matched();
        return rows.length === 1 ? { data: rows[0], error: null } : { data: null, error: { message: 'not found' } };
      },
      async maybeSingle() {
        return { data: matched()[0] ?? null, error: null };
      },
      then(resolve: (v: { data: Row[] | null; count: number; error: null }) => unknown) {
        let rows = matched();
        if (limitN !== undefined) rows = rows.slice(0, limitN);
        return Promise.resolve({ data: head ? null : rows, count: rows.length, error: null }).then(resolve);
      },
    };
    return builder;
  }

  function writeBuilder(table: string, op: 'update' | 'insert', payload: unknown) {
    const filters: Array<(row: Row) => boolean> = [];
    const builder = {
      eq: (col: string, val: unknown) => (filters.push((row) => row[col] === val), builder),
      lt: (col: string, val: string) => (filters.push((row) => (row[col] as string) < val), builder),
      contains: (col: string, val: Record<string, unknown>) => (filters.push((row) => containsMatch(row, col, val)), builder),
      select: () => builder,
      async single() {
        const { data } = await run();
        return { data: data?.[0] ?? null, error: null };
      },
      then(resolve: (v: { data: Row[]; error: null }) => unknown) {
        return run().then(resolve);
      },
    };
    async function run() {
      writes.push({ table, op, payload });
      const list = (tables[table] ??= []);
      const affected: Row[] = [];
      if (op === 'insert') {
        for (const p of Array.isArray(payload) ? payload : [payload]) {
          const row = { id: `fake-${Math.random().toString(36).slice(2, 8)}`, ...(p as Row) };
          list.push(row);
          affected.push(row);
        }
      } else {
        for (const row of list) {
          if (filters.every((f) => f(row))) {
            Object.assign(row, payload as Row);
            affected.push(row);
          }
        }
      }
      return { data: affected, error: null };
    }
    return builder;
  }

  return {
    from(table: string) {
      return {
        select: (_cols?: string, opts?: { head?: boolean }) => queryBuilder(table, opts?.head === true).select(),
        update: (payload: unknown) => writeBuilder(table, 'update', payload),
        insert: (payload: unknown) => writeBuilder(table, 'insert', payload),
        upsert: (payload: unknown) => writeBuilder(table, 'insert', payload),
      };
    },
  };
}

// ── Module mocks ─────────────────────────────────────────────────────────
let fakeTables: Record<string, Row[]>;
let writes: Array<{ table: string; op: string; payload: unknown }>;

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => makeFakeAdminClient(fakeTables),
}));

const analyzePlayerMock = vi.fn();
vi.mock('@/lib/coachhelm/core', () => ({
  coachHelmIntelligence: { analyzePlayer: (...args: unknown[]) => analyzePlayerMock(...args) },
  isCoachHelmEnabledForCoach: vi.fn(async () => ({ effectivelyEnabled: true })),
  isCoachHelmEnabledForPlayer: vi.fn(async () => ({ effectivelyEnabled: true })),
}));

vi.mock('@/lib/coachhelm/v3/intent/loader', () => ({
  loadAlertPostureForPlayer: vi.fn(async () => null),
}));

const pushMock = vi.fn(async (..._args: unknown[]) => ({ success: true }));
vi.mock('@/lib/notifications/push', () => ({
  sendPushNotification: (...args: unknown[]) => pushMock(...args),
}));

vi.mock('@/lib/server-error-logger', () => ({
  logServerError: vi.fn(async () => {}),
  logServerEvent: vi.fn(async () => {}),
  logServerException: vi.fn(async () => {}),
}));

// Import AFTER the mocks above — importing the action file runs its
// module-scope `__registerTriggerPlayerInsightsAfterRound(...)` side effect.
import '@/app/golf/actions/insights-coachhelm';
import { triggerPlayerInsightsAfterRound } from '@/lib/coachhelm/core/trigger-insights-bridge';

const DAY_MS = 24 * 60 * 60 * 1000;
const agedIso = new Date(Date.now() - 4 * DAY_MS).toISOString();
const resolvedIso = new Date(Date.now() - 8 * DAY_MS).toISOString();

/** What the old writer turned into v2 rows: one confident composed insight and one high-impact active pattern. */
const LEGACY_ANALYSIS = {
  insights: [{ headline: 'Three-putts cost you', body: 'Lag putting', tone: 'cautionary', confidence: 0.95, strokeImpact: 2.5 }],
  patterns: [{ id: 'pat-1', isActive: true, strokeImpact: 3, confidence: 0.95, description: 'Lag misses', recommendation: 'Ladder drill', patternType: 'putting', support: 0.6, sampleSize: 30, occurrenceCount: 12 }],
  predictions: [],
};

/** Stands in for analyzePlayer's v3 generators: one read born visible this run, one born tentative. */
function v3GeneratorsWrite() {
  const now = new Date().toISOString();
  fakeTables.golf_coach_insights!.push(
    { id: 'v3-new-visible', player_id: 'player-1', coach_id: 'coach-1', status: 'active', engine_version: 'v3', signature: 'v3:putt', lifecycle_state: 'detected', evidence: { sample_n: 30 }, created_at: now, metadata: { first_visible_at: now } },
    { id: 'v3-new-tentative', player_id: 'player-1', coach_id: 'coach-1', status: 'active', engine_version: 'v3', signature: 'v3:par', lifecycle_state: 'tentative', evidence: { sample_n: 30 }, created_at: now, metadata: {} },
  );
}

function v2Rows(): Row[] {
  return (fakeTables.golf_coach_insights ?? []).filter(
    (r) => (r.metadata as Row | undefined)?.v2_engine === true || r.engine_version === 'v2',
  );
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('triggerPlayerInsightsAfterRound — the hidden v2 writer is retired', () => {
  beforeEach(() => {
    analyzePlayerMock.mockReset();
    pushMock.mockClear();
    writes = [];
    fakeTables = {
      golf_team_members: [
        { player_id: 'player-1', team_id: 'team-1', status: 'active', golf_teams: { organization_id: 'org-1' } },
      ],
      golf_coaches: [{ id: 'coach-1', organization_id: 'org-1', user_id: 'coach-user-1' }],
      golf_coachhelm_settings: [],
      golf_team_coachhelm_settings: [],
      golf_coach_philosophy: [],
      // Enough completed rounds to clear any coach round floor.
      golf_rounds: Array.from({ length: 12 }, (_, i) => ({ id: `r${i}`, player_id: 'player-1', is_test: false, status: 'completed' })),
      golf_coach_insights: [
        // An old v2 row still 'active': the retired sweep would have marked it
        // 'dismissed'. It must now be left alone.
        { id: 'insight-aged', coach_id: 'coach-1', player_id: 'player-1', status: 'active', created_at: agedIso, engine_version: 'v2', metadata: { v2_engine: true } },
        // A genuinely resolved row (P1 B3): never touched.
        { id: 'insight-genuinely-resolved', coach_id: 'coach-1', player_id: 'player-1', status: 'resolved', resolved_at: resolvedIso, lifecycle_state: 'resolved', created_at: resolvedIso, engine_version: 'v2', metadata: { v2_engine: true } },
        // A v3 read that became visible on an earlier run: not "new" this run.
        { id: 'v3-old-visible', player_id: 'player-1', coach_id: 'coach-1', status: 'active', engine_version: 'v3', signature: 'v3:tee', lifecycle_state: 'detected', evidence: { sample_n: 20 }, created_at: agedIso, metadata: { first_visible_at: agedIso } },
      ],
      golf_insight_generation_log: [],
    };
  });

  it('writes no v2 row from either legacy loop, even when the analysis has insights and high-impact patterns', async () => {
    analyzePlayerMock.mockImplementation(async () => {
      v3GeneratorsWrite();
      return LEGACY_ANALYSIS;
    });
    const before = v2Rows().map((r) => r.id);

    const result = await triggerPlayerInsightsAfterRound('player-1');

    expect(result.success).toBe(true);
    expect(v2Rows().map((r) => r.id)).toEqual(before);
    const insightWrites = writes.filter((w) => w.table === 'golf_coach_insights');
    expect(insightWrites).toEqual([]);
  });

  it('no longer sweeps aged v2 rows to dismissed, and leaves a resolved row untouched', async () => {
    analyzePlayerMock.mockResolvedValue({ insights: [], patterns: [], predictions: [] });

    await triggerPlayerInsightsAfterRound('player-1');

    const aged = fakeTables.golf_coach_insights!.find((r) => r.id === 'insight-aged');
    expect(aged?.status).toBe('active');
    const genuine = fakeTables.golf_coach_insights!.find((r) => r.id === 'insight-genuinely-resolved');
    expect(genuine?.status).toBe('resolved');
    expect(genuine?.resolved_at).toBe(resolvedIso);
    expect(genuine?.lifecycle_state).toBe('resolved');
  });

  it('counts and pushes only the reads this run made visible to the coach', async () => {
    analyzePlayerMock.mockImplementation(async () => {
      v3GeneratorsWrite();
      return LEGACY_ANALYSIS;
    });

    const result = await triggerPlayerInsightsAfterRound('player-1');
    await flush();

    // One new visible v3 read; the tentative one, the earlier read and the
    // legacy analysis's would-be v2 rows do not count.
    expect(result).toMatchObject({ success: true, insights_created: 1 });
    expect(pushMock).toHaveBeenCalledTimes(1);
    expect(pushMock).toHaveBeenCalledWith('coachhelm_insight', 'coach-user-1', {
      insightTitle: '1 new insight after round',
      audience: 'coach',
    });
    // The run marker the roster sweep keys on is still written, with the visible count.
    expect(fakeTables.golf_insight_generation_log).toEqual([
      expect.objectContaining({ player_id: 'player-1', insight_type: 'post_round_v2', insights_generated: 1 }),
    ]);
  });

  it('sends no push when the run made nothing visible, however much the legacy analysis found', async () => {
    analyzePlayerMock.mockResolvedValue(LEGACY_ANALYSIS);

    const result = await triggerPlayerInsightsAfterRound('player-1');
    await flush();

    expect(result).toMatchObject({ success: true, insights_created: 0 });
    expect(pushMock).not.toHaveBeenCalled();
    expect(fakeTables.golf_insight_generation_log).toEqual([
      expect.objectContaining({ insight_type: 'post_round_v2', insights_generated: 0 }),
    ]);
  });
});
