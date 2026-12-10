import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
// No flag decides the prompts: a read of one would fail the test.
const isFlagEnabled = vi.fn((_id: string): boolean => false);
vi.mock('@/lib/flags', () => ({ isFlagEnabled: (id: string) => isFlagEnabled(id) }));
const logServerError = vi.fn();
vi.mock('@/lib/server-error-logger', () => ({ logServerError: (...a: unknown[]) => logServerError(...a) }));
const createClient = vi.fn();
vi.mock('@/lib/supabase/server', () => ({ createClient: () => createClient() }));

import { dataPromptsV2ForShotEntry } from '../canary';

type Result = { data: unknown; error: { message: string } | null };

/** golf_team_members for the player: every filter returns itself; awaiting it answers `result`. */
function membersClient(result: Result) {
  const tables: string[] = [];
  return {
    tables,
    client: {
      from(table: string) {
        tables.push(table);
        const b: Record<string, unknown> = {};
        for (const m of ['select', 'eq']) b[m] = () => b;
        b.then = (ok: (r: Result) => unknown, bad: (e: unknown) => unknown) => Promise.resolve(result).then(ok, bad);
        return b;
      },
    },
  };
}

beforeEach(() => {
  isFlagEnabled.mockReset().mockReturnValue(false);
  logServerError.mockReset();
  createClient.mockReset();
  vi.unstubAllEnvs();
});
afterEach(() => {
  vi.unstubAllEnvs();
  expect(isFlagEnabled).not.toHaveBeenCalled();
});

describe('dataPromptsV2ForShotEntry', () => {
  it('no canary list: on, and no team is read', async () => {
    expect(await dataPromptsV2ForShotEntry('p1')).toBe(true);
    expect(createClient).not.toHaveBeenCalled();
  });

  it('canary list: on only for a player on a listed team (read in the player team scope)', async () => {
    vi.stubEnv('HELM_COACHHELM_TEAMS', 'team-a');
    const listed = membersClient({ data: [{ team_id: 'team-a' }], error: null });
    createClient.mockResolvedValue(listed.client);
    expect(await dataPromptsV2ForShotEntry('p1')).toBe(true);
    expect(listed.tables).toEqual(['golf_team_members']);

    createClient.mockResolvedValue(membersClient({ data: [{ team_id: 'team-b' }], error: null }).client);
    expect(await dataPromptsV2ForShotEntry('p2')).toBe(false);
  });

  it('canary list and a failed team read: off (fail closed)', async () => {
    vi.stubEnv('HELM_COACHHELM_TEAMS', 'team-a');
    createClient.mockResolvedValue(membersClient({ data: null, error: { message: 'timeout' } }).client);
    expect(await dataPromptsV2ForShotEntry('p1')).toBe(false);
    createClient.mockRejectedValue(new Error('no cookies'));
    expect(await dataPromptsV2ForShotEntry('p1')).toBe(false);
  });
});

describe('the round entry routes read the prompts through the canary', () => {
  // A route that drew the prompts without this read would ignore
  // HELM_COACHHELM_TEAMS and show them to every team (the #2258 class of bug). Round
  // entry is Clubhouse's (Fairway retired, 2026-11-14): its two routes read it.
  const routes = ['src/clubhouse/routes/round-new.tsx', 'src/clubhouse/routes/round-continue.tsx'];
  it.each(routes)('%s', async (path) => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync(path, 'utf8');
    expect(src).toMatch(/dataPromptsV2ForShotEntry\((?:props\.)?playerId\)/);
    expect(src).not.toMatch(/dataPromptsV2=\{true\}/);
  });
});
