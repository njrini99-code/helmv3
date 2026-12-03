import * as React from 'react';
import { Button, CalendarDaysIcon, SearchIcon } from 'helmv3';

const row: React.CSSProperties = { display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' };

export const Variants = () => (
  <div style={row}>
    <Button variant="primary">Save changes</Button>
    <Button>Secondary</Button>
    <Button variant="ink">Ink</Button>
    <Button variant="ghost">Ghost</Button>
    <Button variant="danger">Remove</Button>
  </div>
);

export const Sizes = () => (
  <div style={row}>
    <Button size="sm" leftIcon={SearchIcon}>Small action</Button>
    <Button size="md">Medium action</Button>
    <Button size="lg" rightIcon={CalendarDaysIcon}>Large action</Button>
  </div>
);

export const States = () => (
  <div style={row}>
    <Button variant="primary" busy>Saving changes</Button>
    <Button disabled>Disabled</Button>
    <Button kbd="N">New round</Button>
  </div>
);
