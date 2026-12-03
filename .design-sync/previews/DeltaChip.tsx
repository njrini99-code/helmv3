import * as React from 'react';
import { DeltaChip } from 'helmv3';

const row: React.CSSProperties = { display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'center' };
const cell: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-start' };
const cap: React.CSSProperties = { font: 'var(--ch-type-caption, 12px/1.3 inherit)', color: 'var(--ch-ink-3, #6b6b60)' };

export const ScoringAverage = () => (
  <div style={row}>
    <div style={cell}>
      <DeltaChip value={-1.4} se={0.5} better="lower" against="than the season average" />
      <span style={cap}>Better (lower)</span>
    </div>
    <div style={cell}>
      <DeltaChip value={1.8} se={0.6} better="lower" against="than the season average" />
      <span style={cap}>Worse (higher)</span>
    </div>
    <div style={cell}>
      <DeltaChip value={-0.3} se={0.9} better="lower" against="than the season average" />
      <span style={cap}>Level (within noise)</span>
    </div>
  </div>
);

export const HigherIsBetter = () => (
  <div style={row}>
    <div style={cell}>
      <DeltaChip value={6} se={2} better="higher" unit="pct" against="than last month" />
      <span style={cap}>Greens in regulation</span>
    </div>
    <div style={cell}>
      <DeltaChip value={-9} se={3} better="higher" unit="pct" against="than last month" />
      <span style={cap}>Fairways hit</span>
    </div>
    <div style={cell}>
      <DeltaChip value={0.6} se={0.2} better="higher" unit="sg" against="than the field" />
      <span style={cap}>Strokes gained: approach</span>
    </div>
  </div>
);

export const Units = () => (
  <div style={row}>
    <div style={cell}>
      <DeltaChip value={-2.1} se={0.7} better="lower" unit="strokes" />
      <span style={cap}>strokes</span>
    </div>
    <div style={cell}>
      <DeltaChip value={12} se={4} better="higher" unit="pts" />
      <span style={cap}>pts</span>
    </div>
    <div style={cell}>
      <DeltaChip value={4} se={1.5} better="higher" unit="pct" />
      <span style={cap}>pct</span>
    </div>
    <div style={cell}>
      <DeltaChip value={-0.4} se={0.15} better="lower" unit="sg" />
      <span style={cap}>sg</span>
    </div>
  </div>
);

export const NoMeasure = () => (
  <div style={row}>
    <div style={cell}>
      <DeltaChip value={-1.1} se={null as unknown as number} better="lower" />
      <span style={cap}>No standard error: never toned</span>
    </div>
    <div style={cell}>
      <DeltaChip value={null as unknown as number} se={null as unknown as number} better="lower" />
      <span style={cap}>No baseline round</span>
    </div>
  </div>
);
