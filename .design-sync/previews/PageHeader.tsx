import * as React from 'react';
import { PageHeader, HeaderToolbar, Button, Badge, Segmented, PlusIcon, DownloadIcon } from 'helmv3';

export const Roster = () => (
  <PageHeader
    eyebrow="Demo University Golf · 2026–27"
    title="Roster"
    meta="14 players · 2 inactive · average handicap 5.3"
    toolbar={
      <HeaderToolbar label="Roster actions">
        <Button size="sm" variant="primary" leftIcon={PlusIcon}>Add player</Button>
      </HeaderToolbar>
    }
  />
);

export const Settings = () => (
  <PageHeader
    tight
    large={false}
    eyebrow="Demo University Golf · 2026–27"
    title="Settings"
    meta="Head coach · coach.alvarez@example.edu"
  />
);

export const WithViewSwitch = () => {
  const [view, setView] = React.useState('season');
  return (
    <PageHeader
      eyebrow="Demo University Golf"
      title="Scoring"
      meta="Team average 72.8 · last 10 rounds"
      detail={<span style={{ display: 'inline-flex', alignSelf: 'flex-start' }}><Badge tone="neutral">Countable rounds only</Badge></span>}
      toolbar={
        <HeaderToolbar label="Scoring actions">
          <Button size="sm" leftIcon={DownloadIcon}>Export</Button>
        </HeaderToolbar>
      }
    >
      <Segmented
        label="Window"
        value={view}
        onChange={setView}
        options={[
          { value: 'season', label: 'Season' },
          { value: 'qualifiers', label: 'Qualifiers' },
          { value: 'last10', label: 'Last 10' },
        ]}
      />
    </PageHeader>
  );
};
