import * as React from 'react';
import { ScoreMark } from 'helmv3';

const row: React.CSSProperties = { display: 'flex', gap: 20, flexWrap: 'wrap', alignItems: 'flex-end' };
const cell: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'center' };
const cap: React.CSSProperties = { font: 'var(--ch-type-caption, 12px/1.3 inherit)', color: 'var(--ch-ink-3, #6b6b60)' };

const labelled = (score: number | null, par: number, name: string, size?: 'sm' | 'md') => (
  <div style={cell} key={name}>
    <ScoreMark score={score as number} par={par} size={size} />
    <span style={cap}>{name}</span>
  </div>
);

export const AgainstPar4 = () => (
  <div style={row}>
    {labelled(2, 4, 'Eagle')}
    {labelled(3, 4, 'Birdie')}
    {labelled(4, 4, 'Par')}
    {labelled(5, 4, 'Bogey')}
    {labelled(6, 4, 'Double')}
    {labelled(null, 4, 'Not played')}
  </div>
);

export const Sizes = () => (
  <div style={row}>
    {labelled(3, 4, 'sm birdie', 'sm')}
    {labelled(4, 4, 'sm par', 'sm')}
    {labelled(5, 4, 'sm bogey', 'sm')}
    {labelled(3, 4, 'md birdie', 'md')}
    {labelled(4, 4, 'md par', 'md')}
    {labelled(5, 4, 'md bogey', 'md')}
  </div>
);

export const AcrossPars = () => (
  <div style={row}>
    {labelled(2, 3, 'Par 3 birdie')}
    {labelled(3, 3, 'Par 3 par')}
    {labelled(4, 5, 'Par 5 birdie')}
    {labelled(5, 5, 'Par 5 par')}
    {labelled(7, 5, 'Par 5 double')}
  </div>
);
