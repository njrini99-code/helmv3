import * as React from 'react';
import { IconButton, EllipsisIcon, PlusIcon, PencilIcon, Trash2Icon, ShareIcon, CalendarPlusIcon } from 'helmv3';

const row: React.CSSProperties = { display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' };

export const Toolbar = () => (
  <div style={row}>
    <IconButton icon={PencilIcon} label="Edit Pinehurst qualifier" />
    <IconButton icon={ShareIcon} label="Share lineup" />
    <IconButton icon={CalendarPlusIcon} label="Add to calendar" />
    <IconButton icon={Trash2Icon} label="Remove event" />
    <IconButton icon={EllipsisIcon} label="More actions" />
  </div>
);

export const Sizes = () => (
  <div style={row}>
    <IconButton variant="secondary" size="sm" icon={PlusIcon} label="Add player (small)" />
    <IconButton variant="secondary" size="md" icon={PlusIcon} label="Add player" />
    <IconButton variant="secondary" size="lg" icon={PlusIcon} label="Add player (large)" />
  </div>
);

export const Variants = () => (
  <div style={row}>
    <IconButton variant="ghost" icon={EllipsisIcon} label="More actions" />
    <IconButton variant="secondary" icon={EllipsisIcon} label="More actions, raised" />
  </div>
);

export const Disabled = () => (
  <div style={row}>
    <IconButton icon={PencilIcon} label="Edit lineup" />
    <IconButton icon={PencilIcon} label="Edit lineup (locked after tee time)" disabled />
  </div>
);
