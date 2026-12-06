import * as React from 'react';
import { Nine, ScrollRegion } from 'helmv3';

const pars = [4, 4, 3, 5, 4, 4, 3, 5, 4, 4, 5, 3, 4, 4, 4, 3, 5, 4];
const scores = [4, 5, 3, 4, 4, 6, 2, 5, 4, 4, 5, 4, 3, 4, 5, 3, 6, 4];
const holes = pars.map((par, i) => ({ n: i + 1, par, score: scores[i] }));

export const FrontNine = () => (
  <ScrollRegion label="Round 1 front nine scorecard">
    <Nine label="Out" caption="Round 1, front nine: par and score by hole" holes={holes.slice(0, 9)} />
  </ScrollRegion>
);

export const BackNine = () => (
  <ScrollRegion label="Round 1 back nine scorecard">
    <Nine label="In" caption="Round 1, back nine: par and score by hole" holes={holes.slice(9)} />
  </ScrollRegion>
);

export const FullRound = () => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
    <ScrollRegion label="Front nine scorecard">
      <Nine label="Out" caption="Front nine" holes={holes.slice(0, 9)} />
    </ScrollRegion>
    <ScrollRegion label="Back nine scorecard">
      <Nine label="In" caption="Back nine" holes={holes.slice(9)} />
    </ScrollRegion>
  </div>
);

export const RoundInProgress = () => (
  <ScrollRegion label="Back nine in progress">
    <Nine
      label="In"
      caption="Back nine, in progress through hole 13"
      holes={holes.slice(9).map((h) => (h.n > 13 ? { ...h, score: null } : h))}
    />
  </ScrollRegion>
);
