import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('../../lib/track-server', () => ({ chLogServer: vi.fn() }));

import { loadRowFollow, rollFollow } from '../practice-home-follow';
import { followParts } from '../../screens/practice/PracticeHome';

/** PRAC-8 (owner, 3 Dec 2026): a coach row's follow-up line, batched for the team; a count that didn't read is left off. */
const roster = new Set(['a', 'b', 'c']);
const base = { seenIds: ['up'], pastIds: ['old'], roster, liveVersion: new Map([['old', 2]]) };

describe('rollFollow', () => {
  it('Seen by counts the roster’s players who opened it, once each', () => {
    const f = rollFollow({ ...base, opens: [{ plan_id: 'up', player_id: 'a' }, { plan_id: 'up', player_id: 'a' }, { plan_id: 'up', player_id: 'gone' }], lines: [], marks: [], makeups: [] });
    expect(f.get('up')).toEqual({ seen: { n: 1, of: 3 } });
  });
  it('own work counts the live version’s lines only, and open make-ups', () => {
    const f = rollFollow({
      ...base,
      opens: [],
      lines: [
        { plan_id: 'old', player_id: 'a', block_id: 'o', version: 2 },
        { plan_id: 'old', player_id: 'b', block_id: 'o', version: 2 },
        { plan_id: 'old', player_id: 'c', block_id: 'o', version: 1 },
      ],
      marks: [{ plan_id: 'old', player_id: 'a', block_id: 'o' }],
      makeups: [{ source_plan_id: 'old', completed_at: null }, { source_plan_id: 'old', completed_at: '2026-12-01T00:00:00Z' }],
    });
    expect(f.get('old')).toEqual({ ownWork: { done: 1, of: 2 }, makeups: 1 });
  });
  it('a read that failed leaves its count off, never a zero', () => {
    const f = rollFollow({ ...base, opens: null, lines: null, marks: [], makeups: null });
    expect(f.size).toBe(0);
  });
});

describe('the row’s words', () => {
  it('says what still needs someone in champagne, and nothing else', () => {
    expect(followParts({ seen: { n: 7, of: 9 } })).toEqual([{ text: 'Seen by 7 of 9', attention: true }]);
    expect(followParts({ seen: { n: 9, of: 9 } })).toEqual([{ text: 'Seen by 9 of 9', attention: false }]);
    expect(followParts({ ownWork: { done: 8, of: 8 }, makeups: 2 })).toEqual([
      { text: 'Own work 8 of 8 done', attention: false },
      { text: '2 make-ups open', attention: true },
    ]);
  });
});

describe('loadRowFollow', () => {
  it('reads in batches, and a failed read never fails Home', async () => {
    const calls: string[] = [];
    const from = (table: string) => {
      const chain = {
        select: () => chain,
        eq: () => chain,
        in: (_c: string, ids: string[]) => {
          calls.push(`${table}:${ids.length}`);
          return chain;
        },
        then: (done: (r: unknown) => unknown) => Promise.resolve(table === 'golf_practice_plan_opens' ? { data: null, error: { code: '57014', message: 'timeout' } } : { data: [], error: null }).then(done),
      };
      return chain;
    };
    const seen = Array.from({ length: 150 }, (_, i) => ({ id: `p${i}` }));
    const f = await loadRowFollow({ from } as never, { seen, past: [{ id: 'old', liveVersion: 2 }], roster });
    expect(calls.filter((c) => c.startsWith('golf_practice_plan_opens'))).toEqual(['golf_practice_plan_opens:100', 'golf_practice_plan_opens:50']);
    expect([...f.values()].some((v) => v.seen)).toBe(false);
  });
});
