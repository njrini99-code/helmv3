'use client';

import { useClubhouseRole } from '../../shell/context';
import { Skeleton } from '../../ui/States';
import { LargeTitleSkeleton } from '../../ui/LargeTitle';

/**
 * The phone skeleton's opening and the sections' well (CH-10405), the one Segmented's place at its 44px phone height (S6,
 * 10 Dec 2026), so the page lands where its skeleton stood for either role. Neither has a role chip (W20).
 */
export function HubSkeletonTop() {
  return (
    <>
      <div className="ch-hb-h">
        <div className="is-plain">
          <Skeleton width={96} height={8} />
          <LargeTitleSkeleton width={150} />
        </div>
        <HubSkeletonStrip />
      </div>
      <div className="ch-hb-seg" aria-hidden="true">
        <Skeleton width="100%" height={44} radius={12} />
      </div>
    </>
  );
}

/**
 * The 4px over the desktop skeleton's title. The coach's role chip that once stood here is gone (W20), so both roles'
 * title blocks are the loaded page's height with this alone.
 */
export function HubSkeletonChip() {
  return <div style={{ height: 4 }} />;
}

/** The strip's row under the title, held at its loaded height (a figure over its words) so the tabs do not move. */
export function HubSkeletonStrip() {
  return (
    <div className="ch-hb-strip ch-hb-strip--skel" aria-hidden="true">
      <Skeleton width={240} height={13} />
    </div>
  );
}

/** A coach's head action, held at the loaded button's size beside the title (a player has none). */
export function HubSkeletonAction() {
  if (useClubhouseRole() !== 'coach') return null;
  return <Skeleton width={187} height={36} radius={10} />;
}
