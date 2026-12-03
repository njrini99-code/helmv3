import * as React from 'react';
import { Avatar } from 'helmv3';

const row: React.CSSProperties = { display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'center' };
const person: React.CSSProperties = { display: 'flex', gap: 10, alignItems: 'center', font: 'var(--ch-type-body)' };

export const Roster = () => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
    <div style={person}><Avatar id="p-okafor" name="Maya Okafor" /><span>Maya Okafor · Junior · Handicap 2.4</span></div>
    <div style={person}><Avatar id="p-brooks" name="Dylan Brooks" /><span>Dylan Brooks · Senior · Handicap 0.8</span></div>
    <div style={person}><Avatar id="p-nakamura" name="Sofia Nakamura" /><span>Sofia Nakamura · Sophomore · Handicap 4.1</span></div>
    <div style={person}><Avatar id="p-marchetti" name="Theo Marchetti" dim /><span style={{ opacity: 0.6 }}>Theo Marchetti · Inactive</span></div>
  </div>
);

export const Sizes = () => (
  <div style={row}>
    <Avatar id="p-okafor" name="Maya Okafor" size="xs" />
    <Avatar id="p-okafor" name="Maya Okafor" size="sm" />
    <Avatar id="p-okafor" name="Maya Okafor" size="md" />
    <Avatar id="p-okafor" name="Maya Okafor" size="lg" />
    <Avatar id="p-okafor" name="Maya Okafor" size="xl" />
  </div>
);

export const Ring = () => (
  <div style={row}>
    <Avatar id="p-brooks" name="Dylan Brooks" size="lg" />
    <Avatar id="p-brooks" name="Dylan Brooks" size="lg" ring />
    <Avatar id="p-nakamura" name="Sofia Nakamura" size="xl" ring />
  </div>
);

export const Tones = () => (
  <div style={row}>
    <Avatar id="a1" name="Maya Okafor" size="lg" />
    <Avatar id="a2" name="Dylan Brooks" size="lg" />
    <Avatar id="a3" name="Sofia Nakamura" size="lg" />
    <Avatar id="a4" name="Theo Marchetti" size="lg" />
    <Avatar id="a5" name="Priya Raman" size="lg" />
    <Avatar id="a6" name="Jamie Rivera" size="lg" />
    <Avatar id="a7" name="Taylor Kim" size="lg" dim />
  </div>
);
