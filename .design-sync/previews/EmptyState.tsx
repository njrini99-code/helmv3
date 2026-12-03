import * as React from 'react';
import { Button, CalendarDaysIcon, ClipboardListIcon, UsersIcon, EmptyState } from 'helmv3';

const noop = () => {};

export const Section = () => (
  <EmptyState
    compact
    icon={CalendarDaysIcon}
    title="No rounds yet"
    body="Posted rounds will appear here."
    action={<Button size="sm" onClick={noop}>Post a round</Button>}
  />
);

export const PageWithProgress = () => (
  <EmptyState
    size="page"
    icon={ClipboardListIcon}
    title="Start your practice history"
    body="Post three rounds and the scoring trend will start to draw itself."
    progress={{ done: 1, total: 3, label: 'rounds posted' }}
    action={<Button variant="primary" onClick={noop}>Post a round</Button>}
    secondaryAction={<Button variant="ghost" onClick={noop}>Import from scorecard</Button>}
  />
);

export const PageActionOnly = () => (
  <EmptyState
    size="page"
    icon={UsersIcon}
    title="No players on the roster"
    body="Invite your team and their availability will show up here."
    action={<Button variant="primary" onClick={noop}>Invite players</Button>}
  />
);

export const FailedRead = () => (
  <EmptyState
    size="page"
    tone="danger"
    title="Couldn't load the roster"
    body="Your connection dropped before the roster arrived. Nothing was lost."
  />
);
