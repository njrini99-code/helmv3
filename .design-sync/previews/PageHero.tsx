import * as React from 'react';
import { PageHero, HeroToneProvider, Button, CalendarPlusIcon, DownloadIcon } from 'helmv3';

export const Canopy = () => (
  <PageHero
    eyebrow="Demo University Golf · 2026–27"
    title="Team stats"
    actions={<Button size="sm" leftIcon={DownloadIcon}>Export</Button>}
  >
    Scoring average 72.8 across 41 countable rounds this season.
  </PageHero>
);

export const Board = () => (
  <HeroToneProvider tone="board">
    <PageHero
      tight
      eyebrow="Demo University Golf · 2026–27"
      title="Team stats"
      figures={[
        { label: 'Rounds', value: 41 },
        { label: 'Players', value: 12 },
        { label: 'Team avg', value: '72.8' },
        { label: 'Window', value: 'Season' },
      ]}
    />
  </HeroToneProvider>
);

export const Topo = () => (
  <HeroToneProvider tone="topo">
    <PageHero
      eyebrow="Thursday · Pinehurst No. 2"
      title="Fall qualifier"
      actions={<Button size="sm" variant="primary" leftIcon={CalendarPlusIcon}>Add to calendar</Button>}
    >
      Tee times start at 8:10. Five of six players confirmed.
    </PageHero>
  </HeroToneProvider>
);

export const Plaque = () => (
  <HeroToneProvider tone="plaque">
    <PageHero eyebrow="Season awards" title="Maya Okafor">
      Low scoring average, 70.9 over 14 rounds.
    </PageHero>
  </HeroToneProvider>
);
