import * as React from 'react';
import { DataTable, Avatar, Surface } from 'helmv3';

type Player = { id: string; name: string; year: string; handicap: number; avg: number; rounds: number };

const players: Player[] = [
  { id: 'p1', name: 'Maya Okafor', year: 'Junior', handicap: 2.4, avg: 71.2, rounds: 14 },
  { id: 'p2', name: 'Dylan Brooks', year: 'Senior', handicap: 0.8, avg: 70.4, rounds: 16 },
  { id: 'p3', name: 'Sofia Nakamura', year: 'Sophomore', handicap: 4.1, avg: 73.6, rounds: 12 },
  { id: 'p4', name: 'Priya Raman', year: 'Junior', handicap: 3.3, avg: 72.1, rounds: 13 },
  { id: 'p5', name: 'Theo Marchetti', year: 'Freshman', handicap: 9.7, avg: 78.9, rounds: 9 },
];

/*
 * DataTable owns structure and behaviour only: each screen brings its own grid through `classNames`
 * (the roster does it with .ch-rs-row in styles/roster.css). These preview-local `ds-dt-*` rules are the same
 * pattern for a five-column table: the grid, the header type, the sort buttons and the selected row.
 */
const css = `
.ds-dt { padding: 6px; }
.ds-dt-row {
  display: grid;
  grid-template-columns: minmax(180px, 1.6fr) 96px 88px 104px 72px;
  gap: 16px;
  align-items: center;
  padding: 8px 12px;
  border-bottom: var(--ch-hairline-w) solid var(--ch-border-hairline);
  border-radius: var(--ch-radius-md);
  transition: background-color var(--ch-dur-quick) var(--ch-ease);
}
.ds-dt-row:last-child { border-bottom: 0; }
.ds-dt-row:not(.ds-dt-row--head):hover { background: var(--ch-ivory-50); }
.ds-dt-row.is-sel { border-bottom-color: transparent; background: #edf4ef; }
.ds-dt-row--head {
  margin-bottom: 2px;
  border-bottom: 0;
  font: var(--ch-type-footnote);
  line-height: var(--ch-lead-label);
  color: var(--ch-text-tertiary);
}
.ds-dt-row .r { justify-self: end; text-align: right; }
.ds-dt-sort {
  display: inline-flex; align-items: center; gap: 4px;
  margin: -4px -6px; padding: 4px 6px;
  border: 0; border-radius: var(--ch-radius-sm); background: none;
  font: var(--ch-type-footnote); line-height: var(--ch-lead-label);
  color: inherit; cursor: pointer;
}
.ds-dt-sort.is-on { color: var(--ch-text-primary); }
.ds-dt-sort:hover { color: var(--ch-text-primary); }
.ds-dt-sort:focus-visible { outline: 2px solid var(--ch-border-focus); outline-offset: 2px; }
.ds-dt-arrow { display: inline-flex; visibility: hidden; }
.ds-dt-sort.is-on .ds-dt-arrow { visibility: visible; }
.ds-dt-who {
  display: flex; align-items: center; gap: 12px; min-width: 0;
  padding: 0; border: 0; background: none;
  color: inherit; font: inherit; font-weight: 600; text-align: left; cursor: pointer;
}
.ds-dt-num { font-variant-numeric: tabular-nums; }
`;

const sorters: Record<string, (a: Player, b: Player) => number> = {
  name: (a, b) => a.name.localeCompare(b.name),
  handicap: (a, b) => a.handicap - b.handicap,
  avg: (a, b) => a.avg - b.avg,
  rounds: (a, b) => b.rounds - a.rounds,
};

const who = (p: Player, onClick?: () => void) => (
  <button type="button" className="ds-dt-who" onClick={onClick}>
    <Avatar id={p.id} name={p.name} size="sm" />
    {p.name}
  </button>
);

export const Roster = () => {
  const [sort, setSort] = React.useState('avg');
  const rows = [...players].sort(sorters[sort]);
  return (
    <>
      <style>{css}</style>
      <Surface padded={false}>
        <DataTable
          label="Roster"
          rows={rows}
          rowKey={(p: Player) => p.id}
          primary=".ds-dt-who"
          sort={sort}
          onSort={setSort}
          classNames={{
            table: 'ds-dt',
            head: 'ds-dt-row ds-dt-row--head',
            row: () => 'ds-dt-row',
            sort: 'ds-dt-sort',
            sortArrow: 'ds-dt-arrow',
          }}
          columns={[
            { id: 'name', header: 'Player', sortKey: 'name', cell: (p: Player) => who(p) },
            { id: 'year', header: 'Class', cell: (p: Player) => p.year },
            { id: 'handicap', header: 'Handicap', headerLabel: 'Handicap index', sortKey: 'handicap', align: 'end', className: 'ds-dt-num', cell: (p: Player) => p.handicap.toFixed(1) },
            { id: 'avg', header: 'Scoring avg', sortKey: 'avg', sortDirection: 'ascending', align: 'end', className: 'ds-dt-num', cell: (p: Player) => p.avg.toFixed(1) },
            { id: 'rounds', header: 'Rounds', sortKey: 'rounds', sortDirection: 'descending', align: 'end', className: 'ds-dt-num', cell: (p: Player) => p.rounds },
          ]}
        />
      </Surface>
    </>
  );
};

export const SelectedRow = () => {
  const [selected, setSelected] = React.useState('p2');
  const rows = [...players].sort(sorters.avg);
  return (
    <>
      <style>{css}</style>
      <Surface padded={false}>
        <DataTable
          label="Qualifier scores"
          rows={rows}
          rowKey={(p: Player) => p.id}
          primary=".ds-dt-who"
          selected={selected}
          onSelect={setSelected}
          classNames={{
            table: 'ds-dt',
            head: 'ds-dt-row ds-dt-row--head',
            row: (p: Player) => 'ds-dt-row' + (selected === p.id ? ' is-sel' : ''),
          }}
          columns={[
            { id: 'name', header: 'Player', cell: (p: Player) => who(p, () => setSelected(p.id)) },
            { id: 'year', header: 'Class', cell: (p: Player) => p.year },
            { id: 'handicap', header: 'Handicap', align: 'end', className: 'ds-dt-num', cell: (p: Player) => p.handicap.toFixed(1) },
            { id: 'avg', header: 'Scoring avg', align: 'end', className: 'ds-dt-num', cell: (p: Player) => p.avg.toFixed(1) },
            { id: 'rounds', header: 'Rounds', align: 'end', className: 'ds-dt-num', cell: (p: Player) => p.rounds },
          ]}
        />
      </Surface>
    </>
  );
};
