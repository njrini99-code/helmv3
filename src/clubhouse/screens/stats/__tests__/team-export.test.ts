import { describe, expect, it } from 'vitest';
import { teamStatsCsv } from '../team-export';
import { filterFor } from '../../../data/stats-filter';
import type { ChTeamStats } from '../../../data/stats-team';

const row = (over: Partial<ChTeamStats['grid'][number]> = {}): ChTeamStats['grid'][number] => ({
  id: 'p1', name: 'Ada Lin', rounds: 10, sgRounds: 7, legs: [0.123, -0.456, null, 1], total: 0.667, change: null, avg: 73.25, ...over,
});

describe('Team Stats export (S9, stats audit 2026-12-02)', () => {
  it('says what each figure is: the window dates, every round, the rounds with strokes gained, the baseline and the estimate rule', () => {
    const f = teamStatsCsv([row()], { teamName: 'Demo University', filter: filterFor('season'), meta: { from: '2026-09-01', to: '2026-11-20', baseline: 'the Tour baseline', estimated: 'exclude' } });
    expect(f.head).toEqual(['Player', 'From', 'To', 'Rounds', 'Scoring avg', 'Rounds with SG', 'SG Off the tee', 'SG Approach', 'SG Around green', 'SG Putting', 'SG total', 'Baseline', 'Estimated SG']);
    expect(f.rows[0]).toEqual(['Ada Lin', '2026-09-01', '2026-11-20', 10, 73.3, 7, 0.12, -0.46, null, 1, 0.67, 'the Tour baseline', 'Left out']);
    expect(f.name).toBe('demo-university-stats-season.csv');
  });

  it('a row built without the counts leaves those cells empty rather than guessing', () => {
    const f = teamStatsCsv([row({ sgRounds: undefined, avg: null })], { teamName: 'T', filter: filterFor('season') });
    expect(f.rows[0]![4]).toBeNull();
    expect(f.rows[0]![5]).toBeNull();
    expect(f.rows[0]!.slice(-2)).toEqual([null, null]);
  });
});
