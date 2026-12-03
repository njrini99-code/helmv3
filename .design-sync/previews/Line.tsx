import * as React from 'react';
import { Line, Surface } from 'helmv3';

const fall = [
  { x: 'Sep 8', y: 76 },
  { x: 'Sep 15', y: 74 },
  { x: 'Sep 22', y: 77 },
  { x: 'Sep 29', y: 73 },
  { x: 'Oct 6', y: 72 },
  { x: 'Oct 13', y: 74 },
  { x: 'Oct 20', y: 71 },
  { x: 'Oct 27', y: 70 },
];

export const ScoringTrend = () => (
  <Surface title="Scoring by round" subtitle="Kai Nakamura · fall season">
    <Line
      label="Scores by round, fall season: 76 on Sep 8 improving to 70 on Oct 27."
      lowerIsBetter
      size="desktop"
      ends
      points={fall}
      baseline={{ value: 72, label: 'Par 72' }}
      note="Par 72 · latest 70 (−2)"
    />
  </Surface>
);

export const Phone = () => (
  <div style={{ maxWidth: 360 }}>
    <Surface title="Team scoring" subtitle="Phone size · last 8 rounds">
      <Line
        label="Team scoring average by round, phone: 76 on Sep 8 improving to 70 on Oct 27."
        lowerIsBetter
        size="phone"
        ends
        points={fall}
        baseline={{ value: 73, label: 'Season avg', dashed: true }}
      />
    </Surface>
  </div>
);

export const MissedRound = () => (
  <Surface title="Scoring by round" subtitle="One round missed: a gap, not a zero">
    <Line
      label="Scores by round with the Oct 6 round missed."
      lowerIsBetter
      size="desktop"
      marks="all"
      ends="spread"
      points={[
        { x: 'Sep 15', y: 75 },
        { x: 'Sep 22', y: 77 },
        { x: 'Sep 29', y: 74 },
        { x: 'Oct 6', y: null },
        { x: 'Oct 13', y: 72 },
        { x: 'Oct 20', y: 73 },
      ]}
    />
  </Surface>
);

export const EarlyRead = () => (
  <Surface title="Scoring by round" subtitle="Three rounds in: thin line, hollow points">
    <Line
      label="Early read: three rounds, 78, 76 and 75."
      lowerIsBetter
      early
      size="desktop"
      ends
      points={[
        { x: 'Sep 8', y: 78 },
        { x: 'Sep 15', y: 76 },
        { x: 'Sep 22', y: 75 },
      ]}
      baseline={{ value: 72, label: 'Par 72' }}
    />
  </Surface>
);

export const WithWash = () => (
  <Surface title="Against the team average" subtitle="Shaded between each round and the team average">
    <Line
      label="Rounds against the 74.0 team average."
      lowerIsBetter
      wash="baseline"
      size="desktop"
      marks="trail"
      ends
      points={fall}
      baseline={{ value: 74, label: 'Team avg 74.0', dashed: true }}
    />
  </Surface>
);
