import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/flags/is-enabled', () => ({ isFlagEnabled: vi.fn(() => false) }));

const { v2WriterStopped, V2_WRITER_STOP_FLAG } = await import('../engine-gates');

describe('the old engine switch', () => {
  it('the hidden v2 writer runs unless its own flag is on (off everywhere)', async () => {
    expect(v2WriterStopped()).toBe(false);
    expect(v2WriterStopped(() => true)).toBe(true);
    const { FLAG_REGISTRY } = await import('@/lib/flags/registry.generated');
    const f = FLAG_REGISTRY.find((x) => x.feature_id === V2_WRITER_STOP_FLAG)!;
    expect(f.default).toBe(false);
    expect(f.environment).toEqual({ production: false, preview: false, development: false });
  });
});
