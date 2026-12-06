import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { oldestCacheAsOf } from '../read-tools';

describe('oldestCacheAsOf (audit 2026-12-02, finding 15)', () => {
  it('is the oldest cache row’s own timestamp, so a stale cache shows as stale', () => {
    const at = oldestCacheAsOf([
      { source: 'stats cache', value: 1, as_of: '2026-11-15T10:00:00.000Z' },
      { source: 'stats cache', value: 2, as_of: '2026-10-21T10:00:00.000Z' },
      { source: 'rounds', value: 3, as_of: '2026-09-01T00:00:00.000Z' },
      { source: 'stats cache', value: null, as_of: '2026-01-01T00:00:00.000Z' },
    ]);
    expect(at).toBe('2026-10-21T10:00:00.000Z');
  });

  it('is the time of the read when nothing came from the cache', () => {
    const before = Date.now();
    const at = Date.parse(oldestCacheAsOf([{ source: 'rounds', value: 3, as_of: '2026-09-01T00:00:00.000Z' }]));
    expect(at).toBeGreaterThanOrEqual(before);
  });
});
