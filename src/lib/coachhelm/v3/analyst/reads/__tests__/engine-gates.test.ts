import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/flags/is-enabled', () => ({ isFlagEnabled: vi.fn(() => false) }));

const { readsReplaceCards } = await import('../engine-gates');

describe('the old engine switches', () => {
  it('today\u2019s checks keep writing cards unless the team is on reads', () => {
    expect(readsReplaceCards('t1', { flagOn: () => true, teams: '' })).toBe(false);
    expect(readsReplaceCards('t1', { flagOn: () => false, teams: 't1' })).toBe(false);
    expect(readsReplaceCards('t2', { flagOn: () => true, teams: 't1' })).toBe(false);
    expect(readsReplaceCards('t1', { flagOn: () => true, teams: 't1' })).toBe(true);
    expect(readsReplaceCards('t1', { flagOn: () => { throw new Error('x'); }, teams: 't1' })).toBe(false);
  });
});
