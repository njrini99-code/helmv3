import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('../../lib/track-server', () => ({ chLogServer: vi.fn() }));

import { sgAsCounted } from '../stats-common';
import type { ChSgSourceRead } from '../stats-sg-mix';

// S3 (owner decision 2 Dec 2026): a round card says "Tracked N of 18" when its strokes gained was left out for coverage.
const card = (id: string, sg: number | null) => ({ id, sg });
const counted = [
  { id: 'full', strokes_gained_total: 1.2, holes_played: 18 },
  { id: 'partial', strokes_gained_total: null, holes_played: 18 },
  { id: 'nine', strokes_gained_total: null, holes_played: 9 },
  { id: 'estimate', strokes_gained_total: null, holes_played: 18 },
];
const early = (over: Partial<ChSgSourceRead> = {}): ChSgSourceRead => ({
  measured: new Set(['full']),
  dropped: new Set(['partial', 'nine', 'estimate']),
  error: false,
  tracked: new Map([
    ['full', 18],
    ['partial', 10],
    ['nine', 4],
  ]),
  ...over,
});

describe('sgAsCounted: tracked N of 18', () => {
  const rows = [card('full', 1.2), card('partial', 0.8), card('nine', -0.4), card('estimate', 2.1), card('practice', 0.3)];

  it('marks a round dropped for coverage, with the holes it had and 9 or 18', () => {
    const out = sgAsCounted(rows, counted, early());
    expect(out.find((r) => r.id === 'partial')).toEqual({ id: 'partial', sg: null, sgTracked: { n: 10, of: 18 } });
    expect(out.find((r) => r.id === 'nine')).toEqual({ id: 'nine', sg: null, sgTracked: { n: 4, of: 9 } });
  });

  it('leaves a measured round, a scorecard estimate with no shots and a round not counted unmarked', () => {
    const out = sgAsCounted(rows, counted, early());
    expect(out.find((r) => r.id === 'full')).toEqual({ id: 'full', sg: 1.2 });
    expect(out.find((r) => r.id === 'estimate')).toEqual({ id: 'estimate', sg: null });
    expect(out.find((r) => r.id === 'practice')).toEqual({ id: 'practice', sg: 0.3 });
  });

  it('claims nothing when the measured read failed or was not passed', () => {
    expect(sgAsCounted(rows, counted, early({ error: true })).some((r) => 'sgTracked' in r)).toBe(false);
    expect(sgAsCounted(rows, counted).some((r) => 'sgTracked' in r)).toBe(false);
  });
});
