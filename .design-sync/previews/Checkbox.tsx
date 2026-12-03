import * as React from 'react';
import { Checkbox } from 'helmv3';

function Box({ children, initial, disabled, invalid }: { children: React.ReactNode; initial: boolean; disabled?: boolean; invalid?: boolean }) {
  const [on, setOn] = React.useState(initial);
  return <Checkbox checked={on} onChange={setOn} disabled={disabled} invalid={invalid}>{children}</Checkbox>;
}

const col: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 14, minWidth: 280 };

export const Options = () => (
  <div style={col}>
    <Box initial>Include practice rounds</Box>
    <Box initial={false}>Include tournament rounds</Box>
    <Box initial>Show scores to teammates</Box>
  </div>
);

export const States = () => (
  <div style={col}>
    <Box initial>Maya Okafor is confirmed</Box>
    <Box initial={false} disabled>Locked after the entry deadline</Box>
    <Box initial disabled>Confirmed by your coach</Box>
    <Box initial={false} invalid>I confirm I can travel to Pinehurst</Box>
  </div>
);

export const RosterPicker = () => (
  <div style={col}>
    <Box initial>Maya Okafor</Box>
    <Box initial>Jordan Ellis</Box>
    <Box initial={false}>Priya Raman</Box>
    <Box initial={false}>Caleb Whitfield</Box>
  </div>
);
