import { describe, expect, it, vi } from 'vitest';

vi.mock('../../lib/track-server', () => ({ chLogServer: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }));

import { addDays, addMonths, monthCells } from '../../screens/calendar/model';
import { windowFor } from '../calendar';

/**
 * Stepping inside the loaded window is instant and needs no request (Calendar CONTRACT 60302). The window was the anchor's month
 * grid padded 14 days back and 42 forward, so month view read again on every Prev and Next (12 of 12 steps in a run of twelve,
 * both ways) and week view going back every third step, each one a route push and a dimmed page. It is now the month grid and 42
 * days either side: the grids of the month before and after, and six weeks either way, are all inside it.
 */
describe('the Calendar’s loaded window', () => {
  const anchors = Array.from({ length: 366 }, (_, i) => addDays('2026-01-01', i));
  const grid = (d: string) => {
    const cells = monthCells(d);
    return { from: cells[0]!.date, to: cells[cells.length - 1]!.date };
  };

  it('holds the month grid with 42 days either side', () => {
    for (const a of anchors) {
      const w = windowFor(a);
      const g = grid(a);
      expect(w.from).toBe(addDays(g.from, -42));
      expect(w.to).toBe(addDays(g.to, 42));
    }
  });

  it('holds the grids of the month before and the month after, so Prev and Next in month view stay local', () => {
    for (const a of anchors) {
      const w = windowFor(a);
      for (const n of [-1, 1]) {
        const g = grid(addMonths(a, n));
        expect(g.from >= w.from && g.to <= w.to, `${a} month ${n}`).toBe(true);
      }
    }
  });

  it('holds six weeks either way from the anchor, so a week or day step stays local', () => {
    for (const a of anchors) {
      const w = windowFor(a);
      for (const weeks of [-6, 6]) {
        const d = addDays(a, 7 * weeks);
        expect(d >= w.from && d <= w.to, `${a} ${weeks} weeks`).toBe(true);
      }
    }
  });
});
