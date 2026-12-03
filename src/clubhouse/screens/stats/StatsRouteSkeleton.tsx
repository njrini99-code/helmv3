'use client';

import { useSearchParams } from 'next/navigation';
import { ShsPlayerSkeleton, ShsTeamSkeleton } from './ShsSkeleton';
import { StatsPlayerBentoSkeleton, StatsTeamBentoSkeleton } from './StatsBentoSkeleton';
import { useClubhouseRole } from '../../shell/context';
import { StatsProfileSkeleton, StatsSkeleton } from './StatsSkeleton';
import { useChPhone } from '../../lib/use-phone';
import { parseFilter } from '../../data/stats-filter';

/** `/stats` loads a profile for a player (their own) or for a coach with `?player=` (CH-5403); otherwise the team page (CH-4401). */
export function StatsRouteSkeleton() {
  const params = useSearchParams();
  const player = params.get('player');
  const role = useClubhouseRole();
  const profile = role === 'player' || !!player;
  // The phone draws the phone page's own skeleton (F-44), never the desktop one.
  const phone = useChPhone();
  // The address already names the window, so the loading page draws the real switch on it.
  const filter = parseFilter(Object.fromEntries(params));
  if (phone) return profile ? <ShsPlayerSkeleton filter={filter} coach={role === 'coach'} /> : <ShsTeamSkeleton filter={filter} />;

  // The route always lands on the bento (StatsTeam's and StatsPlayer's default layout), so a desk waits in the bento's shape.
  return profile ? <StatsPlayerBentoSkeleton filter={filter} coach={role === 'coach'} /> : <StatsTeamBentoSkeleton filter={filter} />;
}

/**
 * The same choice for a known page (the dev preview, a shell alias): the phone's own skeleton on a phone (P004-D6, P005-D13); on a
 * desk the skeleton of the layout the page draws, the bento unless it is the board or the tabbed profile (`layout`, as the page's).
 */
export function StatsSkeletonFor({ profile, coach = true, layout = 'bento' }: { profile: boolean; coach?: boolean; layout?: 'bento' | 'board' | 'tabs' }) {
  const phone = useChPhone();
  if (phone) return profile ? <ShsPlayerSkeleton coach={coach} /> : <ShsTeamSkeleton />;
  if (layout === 'bento') return profile ? <StatsPlayerBentoSkeleton coach={coach} /> : <StatsTeamBentoSkeleton />;

  return profile ? <StatsProfileSkeleton coach={coach} /> : <StatsSkeleton />;
}
