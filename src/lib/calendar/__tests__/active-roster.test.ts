import { describe, expect, it } from 'vitest';
import { activeRosterPlayerIds, onRoster } from '../active-roster';

/** Calendar audit 2026-12-03, F6: only players still on the active roster get a team's event messages. */
describe('onRoster', () => {
  const rows = [{ player_id: 'a' }, { player_id: 'b' }, { player_id: null }];
  it('keeps only players on the active roster', () => {
    expect(onRoster(rows, new Set(['a']))).toEqual([{ player_id: 'a' }]);
  });
  it('keeps every row when the roster could not be read, so a failed read never tells no one', () => {
    expect(onRoster(rows, null)).toEqual(rows);
  });
});

describe('activeRosterPlayerIds', () => {
  function client(result: { data: unknown; error: unknown }, seen: Array<[string, unknown]>) {
    const q: Record<string, unknown> = {
      select: () => q,
      eq: (c: string, v: unknown) => {
        seen.push([c, v]);
        return q;
      },
      then: (res: (v: unknown) => unknown) => Promise.resolve(result).then(res),
    };
    return { from: () => q } as never;
  }

  it('reads only active members of the team', async () => {
    const seen: Array<[string, unknown]> = [];
    const ids = await activeRosterPlayerIds(client({ data: [{ player_id: 'a' }, { player_id: null }], error: null }, seen), 't1');
    expect([...(ids ?? [])]).toEqual(['a']);
    expect(seen).toEqual([
      ['team_id', 't1'],
      ['status', 'active'],
    ]);
  });

  it('returns null on a failed read or with no team', async () => {
    expect(await activeRosterPlayerIds(client({ data: null, error: { message: 'boom' } }, []), 't1')).toBeNull();
    expect(await activeRosterPlayerIds(client({ data: [], error: null }, []), null)).toBeNull();
  });
});
