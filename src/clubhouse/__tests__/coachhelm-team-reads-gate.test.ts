import { beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ gate: vi.fn() }));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }));
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: vi.fn() }));
vi.mock('../lib/track-server', () => ({ chLogServer: vi.fn() }));
vi.mock('../data/coachhelm-gate', () => ({ loadCoachHelmGate: m.gate }));

import { loadCoachTeamReads } from '../data/coachhelm-analyst-read';

/** The team reads page had only its flag, no CoachHelm gate (audit sweep 2026-12-02). */
describe('loadCoachTeamReads: the CoachHelm gate', () => {
  const read = vi.fn();
  const client = { from: read } as never;
  beforeEach(() => {
    read.mockReset();
    m.gate.mockReset();
  });

  it('answers off, and reads nothing, when CoachHelm is off for this coach or team', async () => {
    m.gate.mockResolvedValue({ status: 'off', off: { by: 'team', reason: null } });
    expect(await loadCoachTeamReads({ coachId: 'c1', teamId: 't1' }, { client, enabled: true })).toEqual({ status: 'off' });
    expect(m.gate).toHaveBeenCalledWith('c1', 't1');
    expect(read).not.toHaveBeenCalled();
  });

  it('a gate that failed to read is failed, never an empty page', async () => {
    m.gate.mockResolvedValue({ status: 'failed' });
    expect(await loadCoachTeamReads({ coachId: 'c1', teamId: 't1' }, { client, enabled: true })).toEqual({ status: 'failed' });
    expect(read).not.toHaveBeenCalled();
  });

  it('with the flag off it is off before the gate is asked', async () => {
    expect(await loadCoachTeamReads({ coachId: 'c1', teamId: 't1' }, { client, enabled: false })).toEqual({ status: 'off' });
    expect(m.gate).not.toHaveBeenCalled();
  });
});
