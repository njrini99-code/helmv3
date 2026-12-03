// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Measurement } from '@/lib/coachhelm/v3/chat/provenance';
import { Studio } from '..';
import { isRate } from '../from';
import type { StudioPart } from '../types';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => '/', useSearchParams: () => new URLSearchParams() }));

afterEach(cleanup);

// Review of #2723, item 4: a ranking was a 0 to 100 rate whenever every figure ended in "%". A percent change ends in "%" too.
const m = (value: number | null, unit: Measurement['unit'], denominator: number | null): Measurement => ({ value, unit, denominator }) as Measurement;

describe('whether a ranking is a rate', () => {
  it('is a rate only for a share of something counted, inside 0 to 100', () => {
    expect(isRate([m(61, 'percent', 144), m(48, 'percent', 120)])).toBe(true);
    // A change in percent has no denominator, and may pass 100 or fall below 0.
    expect(isRate([m(12, 'percent', null), m(4, 'percent', null)])).toBe(false);
    expect(isRate([m(140, 'percent', 10)])).toBe(false);
    expect(isRate([m(-6, 'percent', 10)])).toBe(false);
    expect(isRate([m(71.4, 'score', 4)])).toBe(false);
    expect(isRate([])).toBe(false);
  });
});

const ranking = (values: number[], rate?: boolean): StudioPart => ({
  kind: 'ranking',
  data: {
    label: 'Change in GIR',
    signed: false,
    highlight: null,
    rate,
    rows: values.map((v, i) => ({ rank: i + 1, id: `p${i}`, label: `Player ${i + 1}`, display: `+${v}%`, of: null, value: v, pct: v, tone: 'plain' as const })),
  },
});

const ends = (part: StudioPart) => {
  const { container } = render(<Studio part={part} size="full" />);
  return [...container.querySelectorAll<HTMLElement>('.ch-aks-bar')].map((b) => b.style.getPropertyValue('--ch-bar-to'));
};

describe('a ranking of percent changes', () => {
  it('draws on an axis fitted from zero, not on a 0 to 100 scale it would barely start', () => {
    // +8% is the longest bar and runs the whole width; on a rate's scale it would have stopped at 8%.
    expect(ends(ranking([8, 5, 3]))).toEqual(['100%', '62.5%', '37.5%']);
  });

  it('keeps a rate on its whole scale', () => {
    expect(ends(ranking([80, 50, 30], true))).toEqual(['80%', '50%', '30%']);
  });
});
