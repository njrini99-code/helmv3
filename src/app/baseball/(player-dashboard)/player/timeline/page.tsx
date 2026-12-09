// =============================================================================
// src/app/baseball/(player-dashboard)/player/timeline/page.tsx
//
// Player "My Timeline" — the player-facing development story, server component.
//
// THE GAP THIS CLOSES: the getPlayerTimeline read model + ProfileTimeline both
// carry a careful viewerRole==='player' branch (sees 'team' + their OWN
// 'player_only' coach notes, NEVER 'staff_only'), but until now NO player-
// dashboard route rendered it — the only player "timeline" was the recruiting
// Journey page, a different domain (schools/interest) that never touches
// baseball_player_timeline_events. The player half of the source -> signal ->
// action -> timeline -> outcome loop had no surface. This page is that surface.
//
// SELF-ONLY: the player is resolved from the server-validated active context
// (getActiveBaseballContext re-validates the team-context cookie against real
// membership rows). The player id is NEVER taken from the URL — it is always
// "me" (context.activePlayerId). getPlayerTimeline ALSO resolves + enforces the
// viewer role server-side from the session, and RLS backs every query, so this
// page cannot widen access even if the context resolved wrong.
//
// HONESTY: the read model never throws — it returns an honest `error` string and
// empty events on failure, which PlayerTimelineFairway renders as an error
// letter (via PlayerTimelineClient). A user who somehow reaches this route as
// staff-only (no player membership on the active team) gets the honest empty
// state below, not a fabricated timeline.
//
// PRESENTATION: header + non-player state now compose the Living-Annual kit
// (SectionMasthead / EditorsLetter) — no data path, action, or read-model call
// below is changed by this.
// =============================================================================

import { redirect } from 'next/navigation';
import Link from 'next/link';

import { getActiveBaseballContext } from '@/lib/baseball/active-context';
import {
  getPlayerTimeline,
  getTimelineAcksForViewer,
  type PlayerTimelineReadModel,
} from '@/lib/baseball/read-models/timeline';
import { PlayerTimelineClient } from '@/components/baseball/player-today/PlayerTimelineClient';
import { IconArrowLeft } from '@/components/icons';
import { fairwayScope } from '@/lib/redesign/flag';
import { SectionMasthead, EditorsLetter, pressableClass } from '@/components/baseball/living-annual';
import { cn } from '@/lib/utils';

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata = {
  title: 'My Timeline · BaseballHelm',
};

export default async function PlayerTimelinePage() {
  // 1. Server-validated active context (cookie re-validated against memberships).
  //
  // TEAMLESS (#463): a player can finish onboarding with NO team ("Skip for
  // Now"), so context resolves null even though onboarding is already done.
  // Redirecting to /baseball/player (the onboarding wizard) bounced such a
  // player right back into setup instead of the honest join-team terminal
  // Today already renders for this exact state (PlayerTodayTeamless). Send
  // them to Today instead — same surface, no dead-end, no onboarding loop.
  const context = await getActiveBaseballContext();
  if (!context) {
    redirect('/baseball/player/today');
  }

  // 2. Resolve the player's own membership on the active team. The context only
  //    carries a playerId when the active ROLE is 'player' (a coach viewing a
  //    team they staff has activePlayerId === null). We never accept a player id
  //    from the URL — this surface is strictly "my own story". When the active
  //    context isn't a player membership we render an honest, non-fabricated
  //    state rather than 500-ing or guessing someone else's timeline.
  const ownPlayerId = context.activeRole === 'player' ? context.activePlayerId : null;

  // 3. Read the viewer-filtered timeline + the caller's ack map. getPlayerTimeline
  //    independently re-resolves the viewer server-side (it does not trust the id
  //    we pass to grant access — it only scopes the query), so this is defense in
  //    depth on top of the context resolution above. Acks are self-scoped.
  let model: PlayerTimelineReadModel | null = null;
  let initialAcks: Record<string, boolean> = {};
  if (ownPlayerId) {
    try {
      model = await getPlayerTimeline(context.activeTeamId, ownPlayerId, { limit: 80 });
      if (model.events.length > 0) {
        initialAcks = await getTimelineAcksForViewer(model.events.map((e) => e.id));
      }
    } catch {
      // Defensive: getPlayerTimeline already swallows its own errors. If a future
      // change lets one escape, degrade to an honest error banner instead of a 500.
      model = {
        playerId: ownPlayerId,
        viewerRole: 'player',
        events: [],
        hiddenCount: 0,
        error: 'Your timeline could not be loaded right now.',
      };
      initialAcks = {};
    }
  }

  return (
    <div className={fairwayScope('min-h-full bg-canvas')}>
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 lg:py-10">
        {/* Back to Today */}
        <Link
          href="/baseball/player/today"
          className={cn(
            pressableClass({ ink: 'team', tint: false }),
            'mb-6 inline-flex items-center gap-1.5 rounded-fw-sm text-eyebrow font-semibold uppercase tracking-[0.14em] text-text-tertiary hover:text-grade-plus',
          )}
        >
          <IconArrowLeft size={14} />
          Back to Today
        </Link>

        <SectionMasthead eyebrow="MY TIMELINE" title="Your development story" ink="team" className="mb-8">
          <p className="max-w-prose text-body text-text-secondary">
            Every stat, practice, lift, note, and insight — in order, with where it came from.
            Acknowledge a coach note to let your staff know you&rsquo;ve seen it.
          </p>
        </SectionMasthead>

        {ownPlayerId && model ? (
          <PlayerTimelineClient model={model} initialAcks={initialAcks} />
        ) : (
          // Honest non-player state: the active context isn't a player membership
          // on this team (e.g. a staff-only account, or a stale-fell-back context).
          // We do NOT fabricate or fetch someone else's timeline.
          <EditorsLetter
            ink="team"
            title="No player timeline here"
            body="Your timeline appears when you're on a roster as a player. Join or switch to a team where you play to see your development story."
          />
        )}
      </div>
    </div>
  );
}
