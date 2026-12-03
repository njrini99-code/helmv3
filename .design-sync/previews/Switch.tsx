import * as React from 'react';
import { Switch } from 'helmv3';

function Toggle({ label, initial, disabled, busy, hideLabel }: { label: string; initial: boolean; disabled?: boolean; busy?: boolean; hideLabel?: boolean }) {
  const [on, setOn] = React.useState(initial);
  return <Switch label={label} checked={on} onChange={setOn} disabled={disabled} busy={busy} hideLabel={hideLabel} />;
}

const col: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 16, minWidth: 280 };

export const Settings = () => (
  <div style={col}>
    <Toggle label="Round reminders" initial />
    <Toggle label="Weekly stats email" initial={false} />
    <Toggle label="Share scores with parents" initial />
  </div>
);

export const States = () => (
  <div style={col}>
    <Toggle label="Tee time alerts" initial />
    <Toggle label="Saving preference" initial busy />
    <Toggle label="Team chat (managed by your coach)" initial disabled />
    <Toggle label="Travel notices (managed by your coach)" initial={false} disabled />
  </div>
);

export const HiddenLabel = () => (
  <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
    <span style={{ color: 'var(--ch-ink, inherit)' }}>Maya Okafor</span>
    <Toggle label="Maya Okafor travelling" initial hideLabel />
  </div>
);
