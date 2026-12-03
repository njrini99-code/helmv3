import * as React from 'react';
import { Segmented } from 'helmv3';

function Toggle({ size, initial, options }: { size?: 'sm' | 'md' | 'lg'; initial: string; options: { value: string; label: string }[] }) {
  const [value, setValue] = React.useState(initial);
  return <Segmented label="View" size={size} value={value} options={options} onChange={setValue} />;
}
const scope = [{ value: 'team', label: 'Team' }, { value: 'player', label: 'Player' }];
const span = [{ value: '5', label: 'Last 5' }, { value: '10', label: 'Last 10' }, { value: 'season', label: 'Season' }];

export const PageToggle = () => <Toggle size="lg" initial="team" options={scope} />;
export const InCard = () => <Toggle size="md" initial="10" options={span} />;
export const Dense = () => <Toggle size="sm" initial="season" options={span} />;
