import * as React from 'react';
import { Badge, Avatar } from 'helmv3';

const row: React.CSSProperties = { display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' };

export const Tones = () => (
  <div style={row}>
    <Badge>Pending</Badge>
    <Badge tone="accent">Selected</Badge>
    <Badge tone="positive">Confirmed</Badge>
    <Badge tone="warning">Needs review</Badge>
    <Badge tone="info">Updated</Badge>
  </div>
);

export const WithDot = () => (
  <div style={row}>
    <Badge dot>Pending</Badge>
    <Badge tone="accent" dot>Selected</Badge>
    <Badge tone="positive" dot>Confirmed</Badge>
    <Badge tone="warning" dot>Needs review</Badge>
    <Badge tone="info" dot>Updated</Badge>
  </div>
);

export const InContext = () => (
  <div style={{ display: 'grid', gap: 14 }}>
    {([
      ['Maya Okafor', 'Confirmed', 'positive'],
      ['Jordan Reyes', 'Pending', 'neutral'],
      ['Sam Whitfield', 'Needs review', 'warning'],
    ] as const).map(([name, label, tone]) => (
      <div key={name} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <Avatar name={name} />
        <span style={{ flex: 1 }}>{name}</span>
        <Badge tone={tone} dot>{label}</Badge>
      </div>
    ))}
  </div>
);
