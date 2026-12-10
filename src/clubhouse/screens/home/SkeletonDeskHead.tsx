'use client';

import type { ReactNode } from 'react';
import { useClubhouseRole } from '../../shell/context';
import { Skeleton } from '../../ui/States';

/** A bar centred in a box the height of its real line, so the text lands where the bar was. */
function Line({ height, children }: { height: number; children: ReactNode }) {
  return <div style={{ display: 'flex', alignItems: 'center', height }}>{children}</div>;
}

/**
 * Desktop Home's head in waiting, in the reader's own shape (the shell's role, as SkeletonPhoneHero): the coach's has the
 * two-line brief; the player's head is the date, the greeting and the two actions. So the dashboard that follows lands
 * where its bars were for either. Without a role (a test, a coach) it draws the coach's.
 */
export function SkeletonDeskHead() {
  const player = useClubhouseRole() === 'player';
  return (
    // Line for line as loaded (perf 2026-10-01, measured with `npm run clubhouse:perf`): the date, the greeting, a two-line sentence and the two actions.
    // The coach's head is a card as loaded (owner, 9 Dec 2026, readable first); the player's head is held as built.
    <header className={'ch-h-head' + (player ? '' : ' ch-h-head--card')} data-canopy-head="tight">
      <Line height={18}>
        <Skeleton width={140} height={13} />
      </Line>
      {/* The sans greeting's line in the framed head (44px type, 47.5px line; WebKit 1440, 2026-10-07). */}
      <Line height={47.5}>
        <Skeleton width={400} height={38} radius={10} />
      </Line>
      {!player && (
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 8, height: 49.6 }}>
          <Skeleton width="90%" height={14} />
          <Skeleton width="60%" height={14} />
        </div>
      )}
      <div className="ch-h-head__actions">
        <Skeleton width={150} height={36} radius={10} />
        <Skeleton width={130} height={36} radius={10} />
      </div>
    </header>
  );
}

