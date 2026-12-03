import * as React from 'react';
import { Button, Inset, Surface } from 'helmv3';

export const Card = () => (
  <Surface
    title="Next qualifier"
    subtitle="Thursday · Pinehurst No. 2"
    footerNote="5 of 6 players confirmed"
    actions={<Button size="sm">Edit</Button>}
  >
    <p style={{ margin: 0 }}>Keep the next action clear and the supporting details easy to scan.</p>
    <Inset>Player availability is still being confirmed.</Inset>
  </Surface>
);

export const Feature = () => (
  <Surface variant="feature" title="Team scoring average" subtitle="Last 10 rounds · countable only">
    <p style={{ margin: 0, font: 'var(--ch-type-figure-hero)' }}>73.4</p>
    <p style={{ margin: 0 }}>Down 1.2 strokes since the fall break.</p>
  </Surface>
);

export const Flat = () => (
  <Surface variant="flat" title="Round notes">
    <p style={{ margin: 0 }}>Missed three greens short on the back nine. Wind picked up after 14; club selection held.</p>
  </Surface>
);
