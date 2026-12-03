import * as React from 'react';
import { LedgerList, LedgerRow, Nine, ScrollRegion, Zone, ZoneBig, ZoneBlock, ZoneNote, Zones } from 'helmv3';

// Maya Okafor, round 1 at Oak Hollow CC: 74 (+2).
const pars = [4, 4, 3, 5, 4, 4, 3, 5, 4];
const scores = [4, 5, 3, 4, 4, 6, 2, 5, 5];
const front = pars.map((par, i) => ({ n: i + 1, par, score: scores[i] }));

// Two figures side by side, as the round review pairs them (its own sheet is a page's, so tokens inline here).
const Pair = ({ items }: { items: { value: string; label: string }[] }) => (
  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 'var(--ch-space-4)' }}>
    {items.map((it) => (
      <div key={it.label} style={{ display: 'grid', gap: 4, paddingTop: 12, borderTop: 'var(--ch-hairline-w) solid var(--ch-border-subtle)' }}>
        <b className="ch-num" style={{ font: 'var(--ch-type-title)', color: 'var(--ch-text-primary)' }}>
          {it.value}
        </b>
        <small style={{ font: 'var(--ch-type-footnote)', color: 'var(--ch-text-secondary)' }}>{it.label}</small>
      </div>
    ))}
  </div>
);

export const TwoBlocksInAZone = () => (
  <Zones>
    <Zone
      n={3}
      title="Tee to green"
      def={
        <>
          Fairways found off the tee, and <b>greens in regulation</b>: the green reached in par minus two strokes.
        </>
      }
      read={
        <>
          <ZoneBig value="56" unit="%" />
          <div className="ch-znlines">
            <span>
              <b>10 of 18</b> greens
            </span>
            <span>
              <b>9 of 14</b> fairways
            </span>
          </div>
        </>
      }
    >
      <ZoneBlock title="Front nine" note="Par and score on each hole. Two birdies, two bogeys and a double on the 6th.">
        <ScrollRegion label="Front nine scorecard">
          <Nine label="Out" caption="Round 1, front nine: par and score by hole" holes={front} />
        </ScrollRegion>
      </ZoneBlock>
      <ZoneBlock title="How close approaches finished" note="10 approach shots that found the green.">
        <Pair
          items={[
            { value: '24', label: 'ft on average' },
            { value: '6', label: 'ft closest, hole 7' },
          ]}
        />
      </ZoneBlock>
    </Zone>
  </Zones>
);

export const ListBlock = () => (
  <Zones>
    <Zone
      n={2}
      title="Scoring"
      def="Where the round was won and lost against par, hole by hole."
      read={
        <>
          <ZoneBig value="+2" tone="bad" />
          <div className="ch-znlines">
            <span>
              <b>74</b> at Oak Hollow CC, par 72
            </span>
          </div>
        </>
      }
    >
      <ZoneBlock title="Where the strokes were lost" note="The holes that cost the most against par. Pick one on the scorecard to see its shots.">
        <LedgerList label="Costliest holes">
          <LedgerRow lead="6" title="Hole 6 · Par 4" meta="Double bogey" trail="+2" onClick={() => {}} />
          <LedgerRow lead="9" title="Hole 9 · Par 4" meta="Bogey" trail="+1" onClick={() => {}} />
          <LedgerRow lead="2" title="Hole 2 · Par 4" meta="Bogey" trail="+1" onClick={() => {}} />
        </LedgerList>
      </ZoneBlock>
    </Zone>
  </Zones>
);

export const TitleOnly = () => (
  <Zones>
    <Zone n={1} alt title="The round" def="What a coach would say first, from the card and the shots.">
      <ZoneBlock title="What the round says" id="ds-zb-says">
        <LedgerList label="What the round says">
          <LedgerRow title="Strong start" meta="Level par through 5, with a birdie on the 4th." />
          <LedgerRow title="One loose hole" meta="The double on the 6th came from a missed fairway left." />
          <LedgerRow title="Close finish" meta="Birdie on the 7th from 6 ft, the closest approach of the day." />
        </LedgerList>
      </ZoneBlock>
    </Zone>
  </Zones>
);

export const NothingRecorded = () => (
  <Zones>
    <Zone n={4} title="On the greens" def="Putts on each hole, and how often the first putt dropped.">
      <ZoneBlock title="Putts on each hole" note="One putt is green, two is neutral, three or more is gold.">
        <ZoneNote>Putts weren’t recorded for this round, so there’s nothing to show here.</ZoneNote>
      </ZoneBlock>
    </Zone>
  </Zones>
);
