'use client';

import { BootSkeleton } from './BootSkeleton';
import type { ChAliasSkeleton } from './NotRebuilt';
import { HomeSkeleton } from '../screens/home/HomeSkeleton';
import { SettingsSkeleton } from '../screens/settings/SettingsSkeleton';
import { CoachHelmSkeleton } from '../screens/coachhelm/CoachHelmSkeleton';
import { AskSkeleton } from '../screens/coachhelm/chat/AskSkeleton';
import { StatsSkeletonFor } from '../screens/stats/StatsRouteSkeleton';
import { RosterSkeleton } from '../screens/roster/RosterSkeleton';
import { QualifierDetailSkeleton, QualifierSelectionSkeleton } from '../screens/qualifiers/QualifiersSkeleton';

/**
 * The skeleton an old address waits on (AliasWait, GAP-S-19): the screen it is on its way to. NotRebuilt loads this
 * module through next/dynamic, never a static import: these skeletons carry Stats', Settings', Qualifiers' and
 * CoachHelm's stylesheets (about 420 KB), and a static import put every one of them in the dashboard layout's own CSS,
 * so every first load, Home's included, waited on them before it painted (iPhone, 2 Dec 2026). Now only an old
 * address that is actually waiting loads them.
 */
export function AliasSkeleton({ which, role }: { which: ChAliasSkeleton | null; role: 'coach' | 'player' }) {
  switch (which) {
    case 'settings-team':
      // eslint-disable-next-line jsx-a11y/aria-role -- role is a component prop, not an ARIA role
      return <SettingsSkeleton role="coach" section="team" opened />;
    case 'settings-golf':
      // eslint-disable-next-line jsx-a11y/aria-role -- role is a component prop, not an ARIA role
      return <SettingsSkeleton role="player" section="golf" opened />;
    case 'coachhelm':
      return <CoachHelmSkeleton view={role} />;
    case 'ask':
      return <AskSkeleton />;
    case 'home':
      return <HomeSkeleton />;
    case 'stats-profile':
      return <StatsSkeletonFor profile coach />;
    case 'stats-team':
      return <StatsSkeletonFor profile={false} />;
    case 'roster':
      return <RosterSkeleton />;
    case 'qualifier':
      return <QualifierDetailSkeleton />;
    case 'qualifier-selection':
      return <QualifierSelectionSkeleton />;
    default:
      // A destination this table doesn't name: the shell's plain page skeleton.
      return <BootSkeleton />;
  }
}
