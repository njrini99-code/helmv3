import * as React from 'react';
import { Skeleton, Surface } from 'helmv3';

// The page's busy state (data-ch-busy) shows the bars at once; bare, they wait out the busy delay so a fast load never flashes.
const Busy = ({ children }: { children: React.ReactNode }) => <div data-ch-busy="skeleton">{children}</div>;

const stack: React.CSSProperties = { display: 'grid', gap: 10 };

export const TextLines = () => (
  <Busy><div style={{ ...stack, maxWidth: 420 }} role="img" aria-label="Loading round notes">
    <Skeleton width="70%" height={20} />
    <Skeleton width="100%" />
    <Skeleton width="85%" />
    <Skeleton width="60%" />
  </div></Busy>
);

export const CardBlocks = () => (
  <Busy><Surface title="Team scoring average" subtitle="Loading last 10 rounds">
    <div style={stack} role="img" aria-label="Loading scoring average">
      <Skeleton shape="feature" width="100%" height={72} radius={12} />
      <Skeleton shape="block" width="100%" height={48} radius={10} />
    </div>
  </Surface></Busy>
);

export const RosterRows = () => (
  <Busy><div style={{ ...stack, gap: 16, maxWidth: 420 }} role="img" aria-label="Loading roster">
    {[0, 1, 2].map(i => (
      <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <Skeleton width={40} height={40} radius={20} shape="solid" />
        <div style={{ ...stack, gap: 8, flex: 1 }}>
          <Skeleton width={`${60 - i * 8}%`} height={14} />
          <Skeleton width="35%" height={10} />
        </div>
      </div>
    ))}
  </div></Busy>
);
