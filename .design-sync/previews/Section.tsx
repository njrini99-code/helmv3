import * as React from 'react';
import { Section, LedgerList, LedgerRow, Button, Avatar, PlusIcon } from 'helmv3';

const rows = [
  { id: 'p1', name: 'Maya Okafor', meta: 'Junior · Handicap 2.4', avg: '71.2' },
  { id: 'p2', name: 'Dylan Brooks', meta: 'Senior · Handicap 0.8', avg: '70.4' },
  { id: 'p3', name: 'Sofia Nakamura', meta: 'Sophomore · Handicap 4.1', avg: '73.6' },
];

export const WithActions = () => (
  <Section id="lineup" title="Qualifier lineup" meta="Thursday · Pinehurst No. 2 · 3 of 6 confirmed" actions={<Button size="sm" leftIcon={PlusIcon}>Add player</Button>}>
    <LedgerList label="Lineup">
      {rows.map((r) => (
        <LedgerRow key={r.id} lead={<Avatar id={r.id} name={r.name} />} title={r.name} meta={r.meta} trail={r.avg} />
      ))}
    </LedgerList>
  </Section>
);

export const TitleOnly = () => (
  <Section title="Recent rounds">
    <p style={{ margin: 0, font: 'var(--ch-type-body)' }}>
      Okafor shot 69 at Oak Hollow on Tuesday, the team's low round of the fall.
    </p>
  </Section>
);

export const Stacked = () => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
    <Section title="Next up" meta="This week">
      <LedgerList label="Next up">
        <LedgerRow lead="Thu" title="Fall qualifier" meta="Pinehurst No. 2 · 8:10 tee time" />
      </LedgerList>
    </Section>
    <Section title="Later" meta="Next 3 weeks">
      <LedgerList label="Later">
        <LedgerRow lead="Oct 14" title="Invitational, round 1" meta="Oak Hollow CC" />
        <LedgerRow lead="Oct 15" title="Invitational, round 2" meta="Oak Hollow CC" />
      </LedgerList>
    </Section>
  </div>
);
