import { describe, expect, it } from 'vitest';
import { newestFirst, oldestFirst } from '../season';

/** P3 (stats audit 2026-12-02): two rounds on one day are ordered by when they were posted, then by id, never by id alone. */
describe('round order', () => {
  const morning = { id: 'zz', round_date: '2026-11-20', created_at: '2026-11-20T15:00:00Z' };
  const afternoon = { id: 'aa', round_date: '2026-11-20', created_at: '2026-11-20T21:00:00Z' };
  const unposted = { id: 'mm', round_date: '2026-11-20', created_at: null };
  const earlier = { id: 'bb', round_date: '2026-11-19', created_at: '2026-11-21T09:00:00Z' };

  it('newest first: by day, then the later posting, then id; a round with no posting time after one with', () => {
    expect([earlier, morning, unposted, afternoon].sort(newestFirst).map((r) => r.id)).toEqual(['aa', 'zz', 'mm', 'bb']);
  });

  it('oldest first mirrors it on day and posting time', () => {
    expect([afternoon, earlier, morning, unposted].sort(oldestFirst).map((r) => r.id)).toEqual(['bb', 'mm', 'zz', 'aa']);
  });

  it('the id still settles a full tie the same way both ways', () => {
    const a = { id: 'a', round_date: '2026-11-20', created_at: null };
    const b = { id: 'b', round_date: '2026-11-20', created_at: null };
    expect([b, a].sort(newestFirst).map((r) => r.id)).toEqual(['a', 'b']);
    expect([b, a].sort(oldestFirst).map((r) => r.id)).toEqual(['a', 'b']);
  });
});
