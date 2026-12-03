import * as React from 'react';
import { CopyIcon, EllipsisIcon, PencilIcon, ShareIcon, Trash2Icon, Menu } from 'helmv3';

const noop = () => {};
const trigger = (props: any) => (
  <button type="button" className="ch-btn" {...props}>Round actions</button>
);
const stage: React.CSSProperties = { minHeight: 300, padding: 16 };

export const Actions = () => (
  <div style={stage}>
    <Menu
      open
      onOpenChange={noop}
      label="Round actions"
      trigger={trigger}
      items={[
        { label: 'Edit round', icon: PencilIcon, onSelect: noop },
        { label: 'Duplicate', icon: CopyIcon, onSelect: noop },
        { label: 'Share with team', icon: ShareIcon, onSelect: noop },
        { kind: 'separator' },
        { label: 'Delete round', icon: Trash2Icon, danger: true, onSelect: noop },
      ]}
    />
  </div>
);

export const WithShortcutsAndState = () => (
  <div style={stage}>
    <Menu
      open
      onOpenChange={noop}
      label="Roster view"
      width={260}
      trigger={(props: any) => <button type="button" className="ch-btn" {...props}>Roster view</button>}
      items={[
        { label: 'Sort by scoring average', checked: true, onSelect: noop },
        { label: 'Sort by name', onSelect: noop },
        { kind: 'separator' },
        { label: 'Export roster', caption: 'CSV, 12 players', shortcut: 'E', onSelect: noop },
        { label: 'Archive season', disabled: true },
      ]}
    />
  </div>
);
