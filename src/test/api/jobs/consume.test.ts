import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: vi.fn(),
}));

vi.mock('@/lib/server-error-logger', () => ({
  logServerError: vi.fn().mockResolvedValue(undefined),
  logServerEvent: vi.fn().mockResolvedValue(undefined),
  logServerException: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@/lib/coachhelm/core/post-round-trigger', () => ({
  postRoundTrigger: vi.fn().mockResolvedValue({ success: true }),
}));

vi.mock('@/lib/notifications/email', () => ({
  sendEmailNotificationDirect: vi.fn().mockResolvedValue({ success: true }),
}));

vi.mock('@/lib/notifications/push', () => ({
  sendPushNotificationDirect: vi.fn().mockResolvedValue({ success: true }),
}));

import { GET } from '@/app/api/jobs/consume/route';
import { createAdminClient } from '@/lib/supabase/admin';
import { postRoundTrigger } from '@/lib/coachhelm/core/post-round-trigger';

const createAdminMock = vi.mocked(createAdminClient);

function req() {
  return new Request('http://x/api/jobs/consume', {
    headers: { authorization: 'Bearer cs' },
  }) as unknown as import('next/server').NextRequest;
}

describe('GET /api/jobs/consume', () => {
  beforeEach(() => {
    createAdminMock.mockReset();
    process.env.CRON_SECRET = 'cs';
  });

  afterEach(() => {
    delete process.env.CRON_SECRET;
  });

  it('rejects when the bearer token is missing or wrong', async () => {
    const res = await GET(
      new Request('http://x/api/jobs/consume') as unknown as import('next/server').NextRequest,
    );
    expect(res.status).toBe(401);
  });

  it('degrades to a 200 no-op per queue when the pgmq facade is not applied', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'not found' } });
    createAdminMock.mockReturnValue({ rpc } as unknown as ReturnType<typeof createAdminClient>);

    const res = await GET(req());
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; results: Record<string, unknown> };
    expect(body.ok).toBe(true);
    expect(body.results['coachhelm_analysis']).toEqual({ skipped: 'migration-not-applied', code: 'PGRST202' });
  });

  it('makes one depth call and no reads when every queue is empty', async () => {
    const rpc = vi.fn((fn: string) => {
      if (fn === 'helm_jobs_depth') {
        return Promise.resolve({
          data: [
            { queue: 'coachhelm_analysis', queue_length: 0 },
            { queue: 'email_send', queue_length: '0' },
            { queue: 'push_send', queue_length: 0 },
          ],
          error: null,
        });
      }
      return Promise.resolve({ data: [], error: null });
    });
    createAdminMock.mockReturnValue({ rpc } as unknown as ReturnType<typeof createAdminClient>);

    const res = await GET(req());
    expect(res.status).toBe(200);
    expect(rpc.mock.calls.map(([fn]) => fn)).toEqual(['helm_jobs_depth']);
    const body = (await res.json()) as { results: Record<string, unknown> };
    expect(body.results['email_send']).toEqual({ read: 0, acked: 0, failed: 0, deadLettered: 0 });
  });

  it('reads only the queues depth reports as non-empty, and any queue depth omits', async () => {
    const rpc = vi.fn((fn: string, _args?: Record<string, unknown>) => {
      if (fn === 'helm_jobs_depth') {
        return Promise.resolve({
          data: [
            { queue: 'coachhelm_analysis', queue_length: 0 },
            { queue: 'email_send', queue_length: 2 },
          ],
          error: null,
        });
      }
      return Promise.resolve({ data: [], error: null });
    });
    createAdminMock.mockReturnValue({ rpc } as unknown as ReturnType<typeof createAdminClient>);

    await GET(req());
    const reads = rpc.mock.calls
      .filter(([fn]) => fn === 'helm_jobs_read_batch')
      .map(([, args]) => (args as { p_queue: string }).p_queue);
    expect(reads).toEqual(['email_send', 'push_send']);
  });

  it('reads every queue when the depth call fails, so a bad gate never strands messages', async () => {
    const rpc = vi.fn((fn: string) => {
      if (fn === 'helm_jobs_depth') return Promise.resolve({ data: null, error: { code: '57014', message: 'timeout' } });
      return Promise.resolve({ data: [], error: null });
    });
    createAdminMock.mockReturnValue({ rpc } as unknown as ReturnType<typeof createAdminClient>);

    await GET(req());
    expect(rpc.mock.calls.filter(([fn]) => fn === 'helm_jobs_read_batch')).toHaveLength(3);
  });

  it('reads a batch, runs the handler, and acks on success', async () => {
    const rpc = vi.fn((fn: string, args?: Record<string, unknown>) => {
      if (fn === 'helm_jobs_read_batch') {
        if (args?.p_queue === 'coachhelm_analysis') {
          return Promise.resolve({
            data: [{ msg_id: 1, read_ct: 1, enqueued_at: 'x', vt: 'y', message: { roundId: 'r1', playerId: 'p1' } }],
            error: null,
          });
        }
        return Promise.resolve({ data: [], error: null });
      }
      if (fn === 'helm_jobs_ack') return Promise.resolve({ data: true, error: null });
      if (fn === 'helm_jobs_fail') return Promise.resolve({ data: { outcome: 'requeued' }, error: null });
      return Promise.resolve({ data: null, error: null });
    });
    createAdminMock.mockReturnValue({ rpc } as unknown as ReturnType<typeof createAdminClient>);

    const res = await GET(req());
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      results: { coachhelm_analysis: { read: number; acked: number; failed: number } };
    };
    expect(body.results.coachhelm_analysis.read).toBe(1);
    expect(body.results.coachhelm_analysis.acked).toBe(1);
    expect(body.results.coachhelm_analysis.failed).toBe(0);
    expect(postRoundTrigger).toHaveBeenCalledWith(expect.anything(), {
      playerId: 'p1',
      roundId: 'r1',
      triggerReason: 'round_submitted',
    });
    expect(rpc).toHaveBeenCalledWith('helm_jobs_ack', { p_queue: 'coachhelm_analysis', p_msg_id: 1 });
  });

  it('calls helm_jobs_fail when the handler throws', async () => {
    vi.mocked(postRoundTrigger).mockResolvedValueOnce({
      success: false,
      error: 'boom',
      code: 'engine_transient',
      outcome: { kind: 'retryable_failure', code: 'engine_transient', message: 'boom' },
    });
    const rpc = vi.fn((fn: string, args?: Record<string, unknown>) => {
      if (fn === 'helm_jobs_read_batch') {
        if (args?.p_queue === 'coachhelm_analysis') {
          return Promise.resolve({
            data: [{ msg_id: 2, read_ct: 1, enqueued_at: 'x', vt: 'y', message: { roundId: 'r2', playerId: 'p2' } }],
            error: null,
          });
        }
        return Promise.resolve({ data: [], error: null });
      }
      if (fn === 'helm_jobs_fail') return Promise.resolve({ data: { outcome: 'requeued' }, error: null });
      return Promise.resolve({ data: null, error: null });
    });
    createAdminMock.mockReturnValue({ rpc } as unknown as ReturnType<typeof createAdminClient>);

    const res = await GET(req());
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      results: { coachhelm_analysis: { failed: number; acked: number } };
    };
    expect(body.results.coachhelm_analysis.failed).toBe(1);
    expect(body.results.coachhelm_analysis.acked).toBe(0);
    expect(rpc).toHaveBeenCalledWith('helm_jobs_fail', {
      p_queue: 'coachhelm_analysis',
      p_msg_id: 2,
      p_error: expect.stringContaining('boom'),
    });
  });

  it.each([
    ['a parked round (under the floor)', { kind: 'waiting_for_data', code: 'engine_below_round_floor', message: '2 of 3' }],
    ['a teamless player', { kind: 'not_applicable', code: 'engine_no_team_membership', message: 'no roster' }],
    ['a permanent failure', { kind: 'permanent_failure', code: 'engine_error', message: 'bad input' }],
  ] as const)('acks %s instead of requeueing it — the round already carries the outcome (R3)', async (_label, outcome) => {
    vi.mocked(postRoundTrigger).mockResolvedValueOnce({
      success: false,
      error: outcome.message,
      code: outcome.code,
      outcome,
    } as never);
    const rpc = vi.fn((fn: string, args?: Record<string, unknown>) => {
      if (fn === 'helm_jobs_read_batch') {
        if (args?.p_queue === 'coachhelm_analysis') {
          return Promise.resolve({
            data: [{ msg_id: 3, read_ct: 1, enqueued_at: 'x', vt: 'y', message: { roundId: 'r3', playerId: 'p3' } }],
            error: null,
          });
        }
        return Promise.resolve({ data: [], error: null });
      }
      return Promise.resolve({ data: null, error: null });
    });
    createAdminMock.mockReturnValue({ rpc } as unknown as ReturnType<typeof createAdminClient>);

    const res = await GET(req());
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      results: { coachhelm_analysis: { failed: number; acked: number } };
    };
    expect(body.results.coachhelm_analysis.acked).toBe(1);
    expect(body.results.coachhelm_analysis.failed).toBe(0);
    expect(rpc).toHaveBeenCalledWith('helm_jobs_ack', { p_queue: 'coachhelm_analysis', p_msg_id: 3 });
    expect(rpc).not.toHaveBeenCalledWith('helm_jobs_fail', expect.anything());
  });
});
