/**
 * Repair plan R3 / Package 4 — the safety net's three populations.
 *
 * Acceptance (owner plan §5.3): rounds 1–2 wait without a failure; round 3
 * wakes the player when the configured floor is three; no-membership stays
 * quiet; team disable stays quiet; a genuine transient failure retries
 * (bounded); hard failures stay inspectable; a waiting player never creates
 * a recurring retry storm.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createFakeSupabase, type FakeSupabase } from '@/test/fixtures/fake-supabase';

let fake: FakeSupabase;

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: vi.fn(() => fake),
}));

vi.mock('@/lib/coachhelm/core/post-round-trigger', () => ({
  postRoundTrigger: vi.fn(),
}));

const logServerErrorMock = vi.fn(async (..._args: unknown[]) => undefined);
const logServerEventMock = vi.fn(async (..._args: unknown[]) => undefined);
vi.mock('@/lib/server-error-logger', () => ({
  logServerError: (...args: unknown[]) => logServerErrorMock(...args),
  logServerEvent: (...args: unknown[]) => logServerEventMock(...args),
  logServerException: vi.fn().mockResolvedValue(undefined),
}));

import { GET } from '@/app/api/cron/coachhelm-safety-net/route';
import { postRoundTrigger } from '@/lib/coachhelm/core/post-round-trigger';

const postRoundTriggerMock = vi.mocked(postRoundTrigger);

type Row = Record<string, unknown>;
const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();

interface Tables {
  golf_rounds: Row[];
  golf_team_members?: Row[];
  golf_team_coachhelm_settings?: Row[];
  golf_teams?: Row[];
  golf_coaches?: Row[];
  golf_coachhelm_settings?: Row[];
  golf_coach_philosophy?: Row[];
}

function seed(tables: Tables) {
  const rounds = tables.golf_rounds;
  fake = createFakeSupabase({
    tables: {
      golf_team_members: [],
      golf_team_coachhelm_settings: [],
      golf_teams: [],
      golf_coaches: [],
      golf_coachhelm_settings: [],
      golf_coach_philosophy: [],
      ...tables,
    },
    rpc: {
      record_round_coachhelm_terminal_state: async (rawArgs) => {
        const args = rawArgs as {
          p_round_id: string;
          p_analyzed_at: string | null;
          p_failed_at: string | null;
          p_failure_reason: string | null;
        };
        const round = rounds.find((row) => row.id === args.p_round_id);
        if (!round) return { data: null, error: null };
        Object.assign(round, {
          coachhelm_analyzed_at: args.p_analyzed_at,
          coachhelm_failed_at: args.p_failed_at,
          coachhelm_failure_reason: args.p_failure_reason,
        });
        return { data: args.p_round_id, error: null };
      },
    },
  });
}

function callGet() {
  return GET(
    new Request('http://x/api/cron/coachhelm-safety-net', {
      headers: { authorization: 'Bearer cs' },
    }) as unknown as import('next/server').NextRequest,
  );
}

function completed(overrides: Row): Row {
  return {
    status: 'completed',
    team_id: 't1',
    coachhelm_analyzed_at: null,
    coachhelm_failed_at: null,
    coachhelm_failure_reason: null,
    ...overrides,
  };
}

function parked(reason: string, overrides: Row): Row {
  return completed({ coachhelm_failure_reason: reason, ...overrides });
}

function succeeded(roundId: string) {
  return {
    success: true,
    code: 'engine_succeeded' as const,
    outcome: { kind: 'succeeded' as const, code: 'engine_succeeded' as const, message: 'ok' },
    roundId,
  };
}

function round(id: string) {
  return fake.from('golf_rounds').select('*').eq('id', id).maybeSingle();
}

beforeEach(() => {
  vi.clearAllMocks();
  postRoundTriggerMock.mockReset();
  postRoundTriggerMock.mockImplementation(async (_admin, args) => succeeded(args.roundId));
  process.env.CRON_SECRET = 'cs';
});

afterEach(() => {
  delete process.env.CRON_SECRET;
});

describe('safety net — parked rounds (R3)', () => {
  it('a parked round is not re-run every tick: excluded from the never-processed sweep, no engine call', async () => {
    seed({
      golf_rounds: [
        parked('engine_below_round_floor', { id: 'r1', player_id: 'p1', created_at: ago(2 * HOUR_MS) }),
        parked('engine_below_round_floor', { id: 'r2', player_id: 'p1', created_at: ago(HOUR_MS) }),
      ],
    });

    const res = await callGet();
    const body = (await res.json()) as { pending: number; reconciled: { stillParked: number; woken: number; covered: number } };
    expect(body.pending).toBe(0);
    expect(postRoundTriggerMock).not.toHaveBeenCalled();
    expect(body.reconciled).toMatchObject({ woken: 0, covered: 0, stillParked: 2 });
    // Still parked, still not failed.
    expect((await round('r1')).data).toMatchObject({ coachhelm_failed_at: null, coachhelm_failure_reason: 'engine_below_round_floor' });
  });

  it('round 3 wakes the player: the never-processed sweep runs it, and its success covers rounds 1–2', async () => {
    seed({
      golf_rounds: [
        parked('engine_below_round_floor', { id: 'r1', player_id: 'p1', created_at: ago(3 * HOUR_MS) }),
        parked('engine_below_round_floor', { id: 'r2', player_id: 'p1', created_at: ago(2 * HOUR_MS) }),
        // Round 3's own trigger never ran (after() died) — reason NULL, pending.
        completed({ id: 'r3', player_id: 'p1', created_at: ago(HOUR_MS) }),
      ],
    });
    postRoundTriggerMock.mockImplementation(async (admin, args) => {
      await (admin as unknown as FakeSupabase).rpc('record_round_coachhelm_terminal_state', {
        p_round_id: args.roundId,
        p_analyzed_at: new Date().toISOString(),
        p_failed_at: null,
        p_failure_reason: null,
      });
      return succeeded(args.roundId);
    });

    const res = await callGet();
    const body = (await res.json()) as { recovered: number; reconciled: { covered: number; woken: number } };
    expect(body.recovered).toBe(1);
    expect(postRoundTriggerMock).toHaveBeenCalledTimes(1);
    expect(postRoundTriggerMock).toHaveBeenCalledWith(fake, expect.objectContaining({ roundId: 'r3' }));
    expect(body.reconciled).toMatchObject({ covered: 2, woken: 0 });
    for (const id of ['r1', 'r2']) {
      expect((await round(id)).data).toMatchObject({
        coachhelm_failed_at: null,
        coachhelm_failure_reason: 'engine_covered_by_later_run',
      });
      expect((await round(id)).data?.coachhelm_analyzed_at).toBeTruthy();
    }
  });

  it('a legacy FAILED engine_no_recent_rounds round is repaired by the same coverage rule, not a bulk update', async () => {
    seed({
      golf_rounds: [
        completed({
          id: 'old',
          player_id: 'p1',
          created_at: ago(40 * 24 * HOUR_MS),
          coachhelm_failed_at: ago(39 * 24 * HOUR_MS),
          coachhelm_failure_reason: 'engine_no_recent_rounds',
        }),
        completed({ id: 'new', player_id: 'p1', created_at: ago(HOUR_MS), coachhelm_analyzed_at: ago(50 * MINUTE_MS) }),
      ],
    });

    const res = await callGet();
    const body = (await res.json()) as { reconciled: { covered: number } };
    expect(body.reconciled.covered).toBe(1);
    expect(postRoundTriggerMock).not.toHaveBeenCalled();
    expect((await round('old')).data).toMatchObject({
      coachhelm_failed_at: null,
      coachhelm_failure_reason: 'engine_covered_by_later_run',
    });
  });

  it('no membership stays quiet until a roster row appears, then gets ONE run', async () => {
    seed({
      golf_rounds: [
        parked('engine_no_team_membership', { id: 'r1', player_id: 'p1', created_at: ago(3 * HOUR_MS) }),
        parked('engine_no_team_membership', { id: 'r2', player_id: 'p1', created_at: ago(2 * HOUR_MS) }),
      ],
      golf_team_members: [],
    });

    let body = (await (await callGet()).json()) as { reconciled: { woken: number; stillParked: number; covered: number } };
    expect(postRoundTriggerMock).not.toHaveBeenCalled();
    expect(body.reconciled).toMatchObject({ woken: 0, stillParked: 2 });

    // The player joins a team.
    await fake.from('golf_team_members').insert({ player_id: 'p1', team_id: 't1', status: 'active' });
    body = (await (await callGet()).json()) as { reconciled: { woken: number; stillParked: number; covered: number } };
    expect(postRoundTriggerMock).toHaveBeenCalledTimes(1);
    expect(postRoundTriggerMock).toHaveBeenCalledWith(fake, expect.objectContaining({ roundId: 'r2', triggerReason: 'safety_net' }));
    expect(body.reconciled).toMatchObject({ woken: 1, covered: 1 });
    expect((await round('r1')).data).toMatchObject({ coachhelm_failure_reason: 'engine_covered_by_later_run' });
  });

  it('a legacy FAILED engine_membership_missing round wakes the same way', async () => {
    seed({
      golf_rounds: [
        completed({
          id: 'r1',
          player_id: 'p1',
          created_at: ago(20 * 24 * HOUR_MS),
          coachhelm_failed_at: ago(19 * 24 * HOUR_MS),
          coachhelm_failure_reason: 'engine_membership_missing',
        }),
      ],
      golf_team_members: [{ player_id: 'p1', team_id: 't1', status: 'active' }],
    });

    const body = (await (await callGet()).json()) as { reconciled: { woken: number } };
    expect(body.reconciled.woken).toBe(1);
    expect(postRoundTriggerMock).toHaveBeenCalledWith(fake, expect.objectContaining({ roundId: 'r1' }));
  });

  it('team disable stays quiet until both switches are on', async () => {
    seed({
      golf_rounds: [parked('engine_disabled', { id: 'r1', player_id: 'p1', team_id: 't1', created_at: ago(HOUR_MS) })],
      golf_team_coachhelm_settings: [{ team_id: 't1', enabled: false }],
      golf_teams: [{ id: 't1', organization_id: 'o1' }],
      golf_coaches: [{ id: 'c1', organization_id: 'o1', created_at: '2026-01-01' }],
      golf_coachhelm_settings: [{ coach_id: 'c1', enabled: true }],
    });

    let body = (await (await callGet()).json()) as { reconciled: { woken: number; stillParked: number } };
    expect(postRoundTriggerMock).not.toHaveBeenCalled();
    expect(body.reconciled).toMatchObject({ woken: 0, stillParked: 1 });

    // Coach re-enables the team.
    await fake.from('golf_team_coachhelm_settings').update({ enabled: true }).eq('team_id', 't1');
    body = (await (await callGet()).json()) as { reconciled: { woken: number; stillParked: number } };
    expect(postRoundTriggerMock).toHaveBeenCalledTimes(1);
    expect(body.reconciled.woken).toBe(1);
  });

  it('a coach-level disable keeps the round parked even when the team switch is on', async () => {
    seed({
      golf_rounds: [parked('engine_disabled', { id: 'r1', player_id: 'p1', team_id: 't1', created_at: ago(HOUR_MS) })],
      golf_team_coachhelm_settings: [{ team_id: 't1', enabled: true }],
      golf_teams: [{ id: 't1', organization_id: 'o1' }],
      golf_coaches: [{ id: 'c1', organization_id: 'o1', created_at: '2026-01-01' }],
      golf_coachhelm_settings: [{ coach_id: 'c1', enabled: false }],
    });

    const body = (await (await callGet()).json()) as { reconciled: { woken: number; stillParked: number } };
    expect(postRoundTriggerMock).not.toHaveBeenCalled();
    expect(body.reconciled).toMatchObject({ woken: 0, stillParked: 1 });
  });

  it('a coach lowering the round floor wakes the floor-parked player once, without another round', async () => {
    seed({
      golf_rounds: [
        parked('engine_below_round_floor', { id: 'r1', player_id: 'p1', created_at: ago(3 * HOUR_MS) }),
        parked('engine_below_round_floor', { id: 'r2', player_id: 'p1', created_at: ago(2 * HOUR_MS) }),
      ],
      golf_team_members: [{ player_id: 'p1', team_id: 't1', status: 'active' }],
      golf_teams: [{ id: 't1', organization_id: 'o1' }],
      golf_coaches: [{ id: 'c1', organization_id: 'o1', created_at: '2026-01-01' }],
      golf_coach_philosophy: [{ coach_id: 'c1', min_rounds_for_signal: 3 }],
    });

    let body = (await (await callGet()).json()) as { reconciled: { woken: number; stillParked: number; covered: number } };
    expect(postRoundTriggerMock).not.toHaveBeenCalled();
    expect(body.reconciled).toMatchObject({ woken: 0, stillParked: 2 });

    // The coach lowers the floor to two rounds.
    await fake.from('golf_coach_philosophy').update({ min_rounds_for_signal: 2 }).eq('coach_id', 'c1');
    body = (await (await callGet()).json()) as { reconciled: { woken: number; stillParked: number; covered: number } };
    expect(postRoundTriggerMock).toHaveBeenCalledTimes(1);
    expect(postRoundTriggerMock).toHaveBeenCalledWith(fake, expect.objectContaining({ roundId: 'r2', triggerReason: 'safety_net' }));
    expect(body.reconciled).toMatchObject({ woken: 1, covered: 1 });
    expect((await round('r1')).data).toMatchObject({ coachhelm_failure_reason: 'engine_covered_by_later_run' });
  });

  it('a floor-parked player with no philosophy row is held to the default floor', async () => {
    seed({
      golf_rounds: [
        parked('engine_below_round_floor', { id: 'r1', player_id: 'p1', created_at: ago(3 * HOUR_MS) }),
        parked('engine_below_round_floor', { id: 'r2', player_id: 'p1', created_at: ago(2 * HOUR_MS) }),
      ],
      golf_team_members: [{ player_id: 'p1', team_id: 't1', status: 'active' }],
      golf_teams: [{ id: 't1', organization_id: 'o1' }],
      golf_coaches: [{ id: 'c1', organization_id: 'o1', created_at: '2026-01-01' }],
    });

    const body = (await (await callGet()).json()) as { reconciled: { woken: number; stillParked: number } };
    expect(postRoundTriggerMock).not.toHaveBeenCalled();
    expect(body.reconciled).toMatchObject({ woken: 0, stillParked: 2 });
  });

  it('a failed wake-decision read keeps the round parked and logs it', async () => {
    seed({
      golf_rounds: [parked('engine_no_team_membership', { id: 'r1', player_id: 'p1', created_at: ago(HOUR_MS) })],
      golf_team_members: [{ player_id: 'p1', team_id: 't1', status: 'active' }],
    });
    const realFrom = fake.from.bind(fake);
    vi.spyOn(fake, 'from').mockImplementation(((table: string) =>
      table === 'golf_team_members'
        ? {
            select: () => ({
              eq: () => ({
                eq: () => ({ limit: async () => ({ data: null, error: { message: 'boom' } }) }),
              }),
            }),
          }
        : realFrom(table)) as typeof fake.from);

    const body = (await (await callGet()).json()) as { reconciled: { woken: number; stillParked: number } };
    expect(postRoundTriggerMock).not.toHaveBeenCalled();
    expect(body.reconciled).toMatchObject({ woken: 0, stillParked: 1 });
    expect(logServerErrorMock).toHaveBeenCalledWith(
      expect.stringContaining('golf_team_members read failed: boom'),
      expect.anything(),
      'warning',
    );
  });

  it('a woken run that parks again leaves the older rounds parked (no coverage claimed)', async () => {
    seed({
      golf_rounds: [
        parked('engine_no_team_membership', { id: 'r1', player_id: 'p1', created_at: ago(3 * HOUR_MS) }),
        parked('engine_no_team_membership', { id: 'r2', player_id: 'p1', created_at: ago(2 * HOUR_MS) }),
      ],
      golf_team_members: [{ player_id: 'p1', team_id: 't1', status: 'active' }],
    });
    postRoundTriggerMock.mockResolvedValue({
      success: false,
      error: 'under the floor',
      code: 'engine_below_round_floor',
      outcome: { kind: 'waiting_for_data', code: 'engine_below_round_floor', message: 'under the floor' },
    });

    const body = (await (await callGet()).json()) as { reconciled: { woken: number; covered: number; stillParked: number } };
    expect(body.reconciled).toMatchObject({ woken: 1, covered: 0, stillParked: 1 });
    expect((await round('r1')).data).toMatchObject({ coachhelm_failure_reason: 'engine_no_team_membership' });
  });

  it('bounds reconciliation to RECONCILE_PLAYER_LIMIT players per tick and reports the rest as still parked', async () => {
    const rounds: Row[] = [];
    for (let i = 0; i < 60; i++) {
      rounds.push(parked('engine_no_team_membership', { id: `r${i}`, player_id: `p${i}`, created_at: ago(HOUR_MS + i) }));
    }
    seed({
      golf_rounds: rounds,
      golf_team_members: rounds.map((r) => ({ player_id: r.player_id, team_id: 't1', status: 'active' })),
    });

    const body = (await (await callGet()).json()) as { reconciled: { playersExamined: number; woken: number; stillParked: number } };
    expect(body.reconciled.playersExamined).toBe(50);
    expect(body.reconciled.woken).toBe(50);
    expect(body.reconciled.stillParked).toBe(10);
    expect(postRoundTriggerMock).toHaveBeenCalledTimes(50);
  });
});

describe('safety net — transient failures (R3 backoff_with_deadline)', () => {
  it('re-runs a transient failure after the backoff with the next attempt number', async () => {
    seed({
      golf_rounds: [
        completed({
          id: 'r1',
          player_id: 'p1',
          created_at: ago(2 * HOUR_MS),
          coachhelm_failed_at: ago(45 * MINUTE_MS),
          coachhelm_failure_reason: 'engine_timeout',
        }),
      ],
    });

    const body = (await (await callGet()).json()) as { retried: { examined: number; rerun: number; recovered: number } };
    expect(body.retried).toMatchObject({ examined: 1, rerun: 1, recovered: 1 });
    expect(postRoundTriggerMock).toHaveBeenCalledWith(fake, expect.objectContaining({ roundId: 'r1', attempt: 2, triggerReason: 'safety_net' }));
  });

  it('respects the backoff: a failure younger than one tick is not re-run yet', async () => {
    seed({
      golf_rounds: [
        completed({
          id: 'r1',
          player_id: 'p1',
          created_at: ago(2 * HOUR_MS),
          coachhelm_failed_at: ago(5 * MINUTE_MS),
          coachhelm_failure_reason: 'engine_transient',
        }),
      ],
    });

    const body = (await (await callGet()).json()) as { retried: { examined: number } };
    expect(body.retried.examined).toBe(0);
    expect(postRoundTriggerMock).not.toHaveBeenCalled();
  });

  it('an exhausted failure is never selected again, and exhaustion is reported when it happens', async () => {
    seed({
      golf_rounds: [
        completed({
          id: 'r-last',
          player_id: 'p1',
          created_at: ago(2 * HOUR_MS),
          coachhelm_failed_at: ago(HOUR_MS),
          coachhelm_failure_reason: 'engine_timeout:r2',
        }),
        completed({
          id: 'r-done',
          player_id: 'p2',
          created_at: ago(2 * HOUR_MS),
          coachhelm_failed_at: ago(HOUR_MS),
          coachhelm_failure_reason: 'engine_timeout:exhausted',
        }),
      ],
    });
    postRoundTriggerMock.mockResolvedValue({
      success: false,
      error: 'still timing out',
      code: 'engine_timeout',
      outcome: { kind: 'retryable_failure', code: 'engine_timeout', message: 'still timing out' },
    });

    const body = (await (await callGet()).json()) as { retried: { examined: number; rerun: number; exhausted: number } };
    expect(body.retried).toMatchObject({ examined: 1, rerun: 1, exhausted: 1 });
    expect(postRoundTriggerMock).toHaveBeenCalledTimes(1);
    expect(postRoundTriggerMock).toHaveBeenCalledWith(fake, expect.objectContaining({ roundId: 'r-last', attempt: 3 }));
    expect(logServerErrorMock).toHaveBeenCalledWith(
      expect.stringContaining('exhausted its transient-failure retries'),
      expect.objectContaining({ errorCode: 'engine_timeout', extra: expect.objectContaining({ roundId: 'r-last', attempts: 3 }) }),
      'warning',
    );
  });

  it('a permanent failure is never re-run by the safety net', async () => {
    seed({
      golf_rounds: [
        completed({
          id: 'r1',
          player_id: 'p1',
          created_at: ago(2 * HOUR_MS),
          coachhelm_failed_at: ago(HOUR_MS),
          coachhelm_failure_reason: 'engine_error',
        }),
      ],
    });

    const body = (await (await callGet()).json()) as { retried: { examined: number } };
    expect(body.retried.examined).toBe(0);
    expect(postRoundTriggerMock).not.toHaveBeenCalled();
  });
});

describe('safety net — coverage read is batched (Sentry N+1 JAVASCRIPT-NEXTJS-107)', () => {
  function legacyParked(id: string, playerId: string, ageMs: number): Row {
    return completed({
      id,
      player_id: playerId,
      created_at: ago(ageMs),
      coachhelm_failed_at: ago(ageMs - MINUTE_MS),
      coachhelm_failure_reason: 'engine_no_recent_rounds',
    });
  }

  async function golfRoundsReadsFor(playerCount: number): Promise<number> {
    seed({
      golf_rounds: Array.from({ length: playerCount }, (_, i) =>
        legacyParked(`r${i}`, `p${i}`, 40 * 24 * HOUR_MS + i * MINUTE_MS),
      ),
    });
    const fromSpy = vi.spyOn(fake, 'from');
    await callGet();
    return fromSpy.mock.calls.filter(([table]) => table === 'golf_rounds').length;
  }

  it('reads golf_rounds a fixed number of times, however many parked players there are', async () => {
    const one = await golfRoundsReadsFor(1);
    const five = await golfRoundsReadsFor(5);
    expect(five).toBe(one);
  });

  it('covers exactly the players that have a newer analyzed round', async () => {
    seed({
      golf_rounds: [
        legacyParked('a-old', 'pa', 40 * 24 * HOUR_MS),
        completed({ id: 'a-new', player_id: 'pa', created_at: ago(HOUR_MS), coachhelm_analyzed_at: ago(50 * MINUTE_MS) }),
        legacyParked('b-old', 'pb', 39 * 24 * HOUR_MS),
        legacyParked('c-old', 'pc', 38 * 24 * HOUR_MS),
        // pc's analyzed round is OLDER than its parked round: no coverage.
        completed({ id: 'c-older', player_id: 'pc', created_at: ago(60 * 24 * HOUR_MS), coachhelm_analyzed_at: ago(60 * 24 * HOUR_MS) }),
      ],
    });

    const body = (await (await callGet()).json()) as { reconciled: { covered: number; stillParked: number } };
    expect(body.reconciled).toMatchObject({ covered: 1, stillParked: 2 });
    expect((await round('a-old')).data).toMatchObject({ coachhelm_failure_reason: 'engine_covered_by_later_run' });
    expect((await round('b-old')).data).toMatchObject({ coachhelm_failure_reason: 'engine_no_recent_rounds' });
    expect((await round('c-old')).data).toMatchObject({ coachhelm_failure_reason: 'engine_no_recent_rounds' });
  });

  it('a player crowded out of a truncated batch read still gets its own coverage read', async () => {
    const busy = Array.from({ length: 1000 }, (_, i) =>
      completed({ id: `busy-${i}`, player_id: 'pbusy', created_at: ago(HOUR_MS + i * 1000), coachhelm_analyzed_at: ago(HOUR_MS) }),
    );
    seed({
      golf_rounds: [
        legacyParked('busy-old', 'pbusy', 50 * 24 * HOUR_MS),
        legacyParked('quiet-old', 'pquiet', 40 * 24 * HOUR_MS),
        // Older than all 1,000 of pbusy's rows, so a capped batch read drops it.
        completed({ id: 'quiet-new', player_id: 'pquiet', created_at: ago(30 * 24 * HOUR_MS), coachhelm_analyzed_at: ago(30 * 24 * HOUR_MS) }),
        ...busy,
      ],
    });

    const body = (await (await callGet()).json()) as { reconciled: { covered: number } };
    expect(body.reconciled.covered).toBe(2);
    expect((await round('quiet-old')).data).toMatchObject({ coachhelm_failure_reason: 'engine_covered_by_later_run' });
  });
});

describe('safety net — wake-decision reads are batched (Sentry N+1 JAVASCRIPT-NEXTJS-15E / 107, 2026-10-03)', () => {
  // On release ef6e017a2 (after #2078 batched the coverage read) the 02:30Z
  // tick still fired both N+1s: hasActiveMembership/meetsRoundFloor read
  // golf_team_members and counted golf_rounds once per parked player.
  async function readsFor(reason: string, playerCount: number): Promise<Record<string, number>> {
    seed({
      golf_rounds: Array.from({ length: playerCount }, (_, i) =>
        parked(reason, { id: `r${i}`, player_id: `p${i}`, created_at: ago(HOUR_MS + i * MINUTE_MS) }),
      ),
      golf_team_members: Array.from({ length: playerCount }, (_, i) => ({ player_id: `p${i}`, team_id: 't1', status: 'active' })),
      golf_teams: [{ id: 't1', organization_id: 'o1' }],
      golf_coaches: [{ id: 'c1', organization_id: 'o1', created_at: '2026-01-01' }],
      golf_coach_philosophy: [{ coach_id: 'c1', min_rounds_for_signal: 5 }],
    });
    const fromSpy = vi.spyOn(fake, 'from');
    await callGet();
    const counts: Record<string, number> = {};
    for (const [table] of fromSpy.mock.calls) counts[table as string] = (counts[table as string] ?? 0) + 1;
    return counts;
  }

  it('floor-parked players: golf_team_members and golf_rounds reads do not grow with the player count', async () => {
    const one = await readsFor('engine_below_round_floor', 1);
    const five = await readsFor('engine_below_round_floor', 5);
    expect(five.golf_team_members).toBe(one.golf_team_members);
    expect(five.golf_rounds).toBe(one.golf_rounds);
  });

  it('membership-parked players: golf_team_members reads do not grow with the player count', async () => {
    const one = await readsFor('engine_no_team_membership', 1);
    const five = await readsFor('engine_no_team_membership', 5);
    expect(five.golf_team_members).toBe(one.golf_team_members);
  });

  it('the batched reads decide exactly as the per-player reads did', async () => {
    seed({
      golf_rounds: [
        parked('engine_no_team_membership', { id: 'm-in', player_id: 'pin', created_at: ago(2 * HOUR_MS) }),
        parked('engine_no_team_membership', { id: 'm-out', player_id: 'pout', created_at: ago(2 * HOUR_MS) }),
        parked('engine_below_round_floor', { id: 'f-1', player_id: 'pf', created_at: ago(3 * HOUR_MS) }),
        parked('engine_below_round_floor', { id: 'f-2', player_id: 'pf', created_at: ago(2 * HOUR_MS) }),
        parked('engine_below_round_floor', { id: 'g-1', player_id: 'pg', created_at: ago(2 * HOUR_MS) }),
      ],
      golf_team_members: [
        { player_id: 'pin', team_id: 't1', status: 'active' },
        { player_id: 'pout', team_id: 't1', status: 'inactive' },
        { player_id: 'pf', team_id: 't1', status: 'active' },
        { player_id: 'pg', team_id: 't1', status: 'active' },
      ],
      golf_teams: [{ id: 't1', organization_id: 'o1' }],
      golf_coaches: [{ id: 'c1', organization_id: 'o1', created_at: '2026-01-01' }],
      golf_coach_philosophy: [{ coach_id: 'c1', min_rounds_for_signal: 2 }],
    });

    const body = (await (await callGet()).json()) as { reconciled: { woken: number; stillParked: number } };
    const woken = postRoundTriggerMock.mock.calls.map(([, args]) => args.roundId).sort();
    // pin has an active row; pf has 2 completed rounds against a floor of 2.
    // pout's only row is inactive; pg has 1 round.
    expect(woken).toEqual(['f-2', 'm-in']);
    expect(body.reconciled.woken).toBe(2);
  });
});
