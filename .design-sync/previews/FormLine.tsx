import * as React from 'react';
import { FormLine } from 'helmv3';

const row: React.CSSProperties = { display: 'flex', gap: 28, flexWrap: 'wrap', alignItems: 'center' };
const cell: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-start' };
const cap: React.CSSProperties = { font: 'var(--ch-type-caption, 12px/1.3 inherit)', color: 'var(--ch-ink-3, #6b6b60)' };

export const Improving = () => (
  <div style={cell}>
    <FormLine data={[78, 76, 77, 74, 73, 72]} label="Scores improved from 78 to 72 over six rounds" />
    <span style={cap}>Last 6 rounds</span>
  </div>
);

export const Trends = () => (
  <div style={row}>
    <div style={cell}>
      <FormLine data={[79, 77, 76, 74, 72]} label="Improving: 79 to 72 over five rounds" />
      <span style={cap}>Improving</span>
    </div>
    <div style={cell}>
      <FormLine data={[72, 73, 75, 74, 77]} label="Slipping: 72 to 77 over five rounds" />
      <span style={cap}>Slipping</span>
    </div>
    <div style={cell}>
      <FormLine data={[75, 74, 76, 74, 75]} label="Steady around 75 over five rounds" />
      <span style={cap}>Steady</span>
    </div>
  </div>
);

export const Bare = () => (
  <div style={row}>
    <div style={cell}>
      <FormLine bare width={96} height={28} data={[80, 78, 79, 75, 74]} label="Roster spark: 80 to 74 over five rounds" />
      <span style={cap}>Roster row spark</span>
    </div>
    <div style={cell}>
      <FormLine bare width={96} height={28} data={[73, 74, 77, 76, 78]} label="Roster spark: 73 to 78 over five rounds" />
      <span style={cap}>Roster row spark</span>
    </div>
  </div>
);

export const ThinHistory = () => (
  <div style={row}>
    <div style={cell}>
      <FormLine data={[76, 74, 75, 72]} label="Four rounds of scoring" />
      <span style={cap}>4 rounds</span>
    </div>
    <div style={cell}>
      <FormLine data={[74]} label="One round: early scoring read" />
      <span style={cap}>1 round</span>
    </div>
    <div style={cell}>
      <FormLine data={[]} label="No scoring history" />
      <span style={cap}>No rounds</span>
    </div>
  </div>
);
