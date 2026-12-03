import * as React from 'react';
import { Slider } from 'helmv3';

function Range(props: { label: string; description?: string; initial: number; min: number; max: number; step: number; format?: (v: number) => string; disabled?: boolean }) {
  const [v, setV] = React.useState(props.initial);
  return <Slider label={props.label} description={props.description} value={v} min={props.min} max={props.max} step={props.step} format={props.format} onChange={setV} disabled={props.disabled} />;
}

const col: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 20, minWidth: 300 };

export const PracticeGoal = () => (
  <div style={col}>
    <Range label="Practice goal" description="Rounds per week for the spring season" initial={60} min={0} max={100} step={10} format={(v) => `${v}%`} />
  </div>
);

export const Formatted = () => (
  <div style={col}>
    <Range label="Putting practice" description="Minutes per session" initial={45} min={15} max={120} step={15} format={(v) => `${v} min`} />
    <Range label="Range balls" initial={80} min={20} max={200} step={20} format={(v) => `${v} balls`} />
  </div>
);

export const Disabled = () => (
  <div style={col}>
    <Range label="Handicap target" description="Set by your coach" initial={8} min={0} max={36} step={1} disabled />
  </div>
);
