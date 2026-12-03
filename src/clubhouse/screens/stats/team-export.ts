import { chCsvName, csvRound, type ChCsvFile, type ChCsvValue } from '../../lib/csv';
import type { ChTeamStats } from '../../data/stats-team';
import { isFiltered, rangeOf, type ChFilter } from '../../data/stats-filter';
import { LEGS_LIST } from './legs';

/**
 * Team Stats' export (CTL-P004-019; stats audit 2026-12-02, S9): one row a player, through the shared spreadsheet-safe CSV
 * (lib/csv.ts). Each row says what its figures are, so a file read later stands on its own:
 *   From, To            the first and last round dates of the window the page was on
 *   Rounds              every round in the window (the scoring average reads these)
 *   Rounds with SG      the rounds the strokes gained columns average (a round posted as a total only, or one whose strokes gained the
 *                       estimate rule left out, has none)
 *   Baseline            what zero is
 *   Estimated SG        whether strokes gained estimated from the scorecard is counted ("Counted") or left out ("Left out")
 * Figures are bare numbers (two decimals for strokes gained, one for the scoring average), so a spreadsheet sums and sorts them.
 */
export function teamStatsCsv(
  grid: ChTeamStats['grid'],
  opts: { teamName: string; filter: ChFilter; meta?: ChTeamStats['exportMeta'] },
): ChCsvFile {
  const head = ['Player', 'From', 'To', 'Rounds', 'Scoring avg', 'Rounds with SG', ...LEGS_LIST.map((l) => `SG ${l}`), 'SG total', 'Baseline', 'Estimated SG'];
  const meta = opts.meta;
  const estimated = meta ? (meta.estimated === 'include' ? 'Counted' : 'Left out') : null;
  const rows = grid.map((g): ChCsvValue[] => [
    g.name,
    meta?.from ?? null,
    meta?.to ?? null,
    g.rounds,
    csvRound(g.avg, 1),
    g.sgRounds ?? null,
    ...g.legs.map((v) => csvRound(v, 2)),
    csvRound(g.total, 2),
    meta?.baseline ?? null,
    estimated,
  ]);
  return { name: chCsvName(opts.teamName, 'stats', rangeOf(opts.filter), isFiltered(opts.filter) ? 'filtered' : null), head, rows };
}
