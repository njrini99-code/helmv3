/**
 * The checkpoint step's nightly numbers reach background_job_logs.metadata.
 * recordJobRun keeps only top-level scalars of the cron's body, so the nested
 * `checkpoint_lifecycle` object alone is dropped; the counts are flattened
 * beside it. They used to be an info row in admin_events (c7cbbb7a), which the
 * Bridge showed as an open error every night. Synthetic data.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: vi.fn() }));
vi.mock('@/lib/server-error-logger', () => ({
  logServerError: vi.fn().mockResolvedValue(undefined),
  logServerEvent: vi.fn().mockResolvedValue(undefined),
}));
vi.mock('@/lib/admin/job-log', () => ({
  recordJobRun: vi.fn(async (_job: string, fn: () => Promise<Response>) => fn()),
}));
vi.mock('@/lib/coachhelm/core/analytics/effectiveness-writer', () => ({
  rollupInsightEffectivenessForYesterday: vi.fn(async () => ({ ok: true })),
}));
vi.mock('@/lib/coachhelm/core/analytics/prediction-performance-writer', () => ({
  rollupPredictionPerformanceRolling30d: vi.fn(async () => ({ ok: true })),
}));
vi.mock('@/lib/coachhelm/v3/lifecycle/job', () => ({
  runCheckpointLifecycle: vi.fn(async () => ({
    available: true,
    players: 78,
    checkpoints: { player: 3, family: 1, baseline: 0, none: 74 },
    patches: 4,
    lost_cas: 1,
    failed: 0,
    truncated: false,
    corrections_available: false,
    totals: { covered: 5, rechecked: 4, cleared: 2, holds: 1, conflicts: 1, under_review: 0, restored: 0, archived: { stale: 2 } },
  })),
}));

import { GET } from '@/app/api/cron/coachhelm-insight-lifecycle/route';
import { createAdminClient } from '@/lib/supabase/admin';

function emptyScanClient() {
  const b: Record<string, unknown> = {};
  for (const m of ['select', 'in', 'lt', 'order', 'or', 'eq', 'is', 'not', 'gte', 'lte']) b[m] = vi.fn(() => b);
  b.limit = vi.fn(async () => ({ data: [], error: null }));
  return { from: vi.fn(() => b) } as unknown as ReturnType<typeof createAdminClient>;
}

describe('GET /api/cron/coachhelm-insight-lifecycle: checkpoint numbers for the job log', () => {
  beforeEach(() => {
    process.env.CRON_SECRET = 'secret';
    vi.mocked(createAdminClient).mockReturnValue(emptyScanClient());
  });
  afterEach(() => {
    delete process.env.CRON_SECRET;
  });

  it('flattens the checkpoint counts into top-level scalars', async () => {
    const res = await GET(
      new NextRequest('http://x/api/cron/coachhelm-insight-lifecycle', { headers: { authorization: 'Bearer secret' } }),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toMatchObject({
      checkpoint_players: 78,
      checkpoint_patches: 4,
      checkpoint_cleared: 2,
      checkpoint_conflicts: 1,
      checkpoint_archived: 2,
      checkpoint_lost_cas: 1,
      checkpoint_failed: 0,
      checkpoint_truncated: false,
    });
    const scalars = Object.values(body).filter((v) => ['string', 'number', 'boolean'].includes(typeof v));
    // recordJobRun keeps at most 24 scalar keys.
    expect(scalars.length).toBeLessThanOrEqual(24);
  });
});
