import * as React from 'react';
import { Select } from 'helmv3';

function Pick({ label, initial, options, disabled }: { label: string; initial: string; options: { value: string; label: string }[]; disabled?: boolean }) {
  const [v, setV] = React.useState(initial);
  return <Select label={label} value={v} options={options} onChange={setV} disabled={disabled} />;
}

const events = [
  { value: 'pinehurst', label: 'Pinehurst qualifier' },
  { value: 'sandhills', label: 'Sandhills invitational' },
  { value: 'conference', label: 'Conference championship' },
];
const rounds = [
  { value: 'all', label: 'All rounds' },
  { value: 'practice', label: 'Practice rounds' },
  { value: 'tournament', label: 'Tournament rounds' },
];
const col: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 16, minWidth: 280 };

export const Default = () => <div style={col}><Pick label="Event" initial="pinehurst" options={events} /></div>;

export const Filters = () => (
  <div style={col}>
    <Pick label="Event" initial="sandhills" options={events} />
    <Pick label="Round type" initial="all" options={rounds} />
  </div>
);

export const Disabled = () => (
  <div style={col}>
    <Pick label="Event (locked)" initial="conference" options={events} disabled />
  </div>
);
