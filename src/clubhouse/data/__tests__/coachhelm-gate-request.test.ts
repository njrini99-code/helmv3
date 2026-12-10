import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const gate = vi.fn(async () => ({ effectivelyEnabled: true }));
vi.mock('@/lib/coachhelm/core/gate', () => ({ isCoachHelmEnabledForCoach: (...a: unknown[]) => (gate as (...x: unknown[]) => unknown)(...a) }));

import { coachHelmGateForRequest } from '../coachhelm-gate-request';

const here = join(__dirname, '..');
const read = (f: string) => readFileSync(join(here, f), 'utf8');

/**
 * CoachHelm's switch is read once per request (6 Dec 2026). The shell and the board each asked, and every ask read the coach row,
 * the coach's settings and the team's staff again: Sentry showed Home reading the coach 6 to 8 times per load.
 */
describe('the CoachHelm gate, once per request', () => {
  it('passes the acting team through and calls the gate with no override', async () => {
    await coachHelmGateForRequest('coach-1', 'team-1');
    expect(gate).toHaveBeenLastCalledWith('coach-1', undefined, 'team-1');
  });

  it('is what the shell and the board ask, so one render reads once', () => {
    for (const f of ['shell.ts', 'coachhelm-gate.ts']) {
      const src = read(f);
      expect(src, f).toContain("from './coachhelm-gate-request'");
      expect(src, f).not.toContain("from '@/lib/coachhelm/core/gate'");
    }
  });
});
