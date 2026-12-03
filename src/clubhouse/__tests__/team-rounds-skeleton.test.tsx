import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { TeamRoundsSkeleton } from '../screens/rounds/TeamRoundsSkeleton';

afterEach(cleanup);

/**
 * Team rounds in waiting (CH-11413): on a desk the loaded book's own table (`.ch-trd-tbl`, TeamRounds), its label row in the
 * table's columns and a month's band over its rounds, so the rows land where they load; on a phone a month's section and rows.
 */
describe('TeamRoundsSkeleton', () => {
  it('CH-11413 the desk table: the label row, then two months, each a band over rows in the real columns', () => {
    const { container } = render(<TeamRoundsSkeleton />);
    const main = container.querySelector('main[data-ch-code="CH-11413"]')!;
    expect(main.getAttribute('aria-busy')).toBe('true');
    const tbl = main.querySelector('.ch-rd-sk-desk > .ch-trd-tbl')!;
    expect(tbl).not.toBeNull();
    expect(tbl.getAttribute('aria-hidden')).toBe('true');
    // The label row: Date, Player, Course, Tees, Type, Score, To par and the chevron's column.
    const head = tbl.querySelectorAll('.ch-trd-tr--head');
    expect(head).toHaveLength(1);
    expect(head[0]!.children).toHaveLength(8);
    expect(tbl.querySelectorAll('.ch-trd-grp')).toHaveLength(2);
    const rows = [...tbl.querySelectorAll('.ch-trd-tr:not(.ch-trd-tr--head)')];
    expect(rows).toHaveLength(7);
    for (const row of rows) {
      expect([...row.children].map((c) => c.className)).toEqual([
        'ch-trd-td--date',
        'ch-trd-td--who',
        'ch-trd-td--course',
        'ch-trd-td--tee',
        'ch-trd-td--type',
        'r ch-trd-td--score',
        'r ch-trd-td--par',
        'ch-trd-td--go',
      ]);
    }
  });

  it('CH-11413 the phone: one month’s section and its rows, and no table', () => {
    const { container } = render(<TeamRoundsSkeleton />);
    const phone = container.querySelector('.ch-rd-sk-phone > .ch-rd-sk-sec')!;
    expect(phone.querySelectorAll('.ch-rd-sk-row')).toHaveLength(4);
    expect(phone.querySelector('.ch-trd-tbl')).toBeNull();
  });
});
