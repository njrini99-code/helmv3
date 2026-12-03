import * as React from 'react';
import { SearchField } from 'helmv3';

function Search({ initial, placeholder, label }: { initial: string; placeholder: string; label: string }) {
  const [q, setQ] = React.useState(initial);
  return <SearchField label={label} placeholder={placeholder} value={q} onChange={setQ} />;
}

const col: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 16, minWidth: 300 };

export const Empty = () => <div style={col}><Search initial="" label="Search players" placeholder="Search players" /></div>;

export const WithQuery = () => <div style={col}><Search initial="Maya Okafor" label="Search players" placeholder="Search players" /></div>;

export const Contexts = () => (
  <div style={col}>
    <Search initial="" label="Search events" placeholder="Search events" />
    <Search initial="Pinehurst" label="Search drills" placeholder="Search drills" />
  </div>
);
