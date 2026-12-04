'use client';

import { MessageSquare } from 'lucide-react';
import Link from 'next/link';
import type { ChHomeEvent } from '../../data/home';
import { Icon } from '../../ui/Icon';
import { chTrail } from '../../lib/track';
import { nextReplies } from './Week';

/**
 * HOME-2 (owner pick B, 3 Dec 2026): the coach's Up next says where the replies stand, as a three-part bar (going, can't,
 * no reply; maybe too, only when someone said it) with each count in words under it, and Nudges the ones who haven't
 * replied from there. Shown only while the event takes a reply (`replyOpen`, the server's `replyClosedAt`) and someone
 * hasn't answered (`awaiting`), as the desk's Next row does (`nextReplies`, spec B §4). The Nudge only opens Messages
 * prefilled with `nudgeDraft` (20103): it never sends. Coach only: a player's card carries no `replyOpen` (20804, 20806).
 */
export interface ChUpNextTally {
  going: number;
  maybe: number;
  declined: number;
  awaiting: number;
  nudge: { href: string; label: string; aria: string } | null;
}

/** The coach's tally for Up next, or null when the card keeps its plain footer (no reply asked, none missing, or a count unknown). */
export function upNextTally(e: ChHomeEvent, today: string | null): ChUpNextTally | null {
  const replies = nextReplies(e, today);
  if (!replies || e.going == null || e.declined == null) return null;
  return { going: e.going, maybe: e.maybe ?? 0, declined: e.declined, awaiting: e.awaiting?.length ?? 0, nudge: replies.nudge };
}

/** The bar and its words. Sits over the card's stretched title link (home.css `.ch-hm-next__tally`), so the Nudge is its own tap. */
export function UpNextReplies({ tally }: { tally: ChUpNextTally }) {
  const parts: Array<{ key: 'going' | 'maybe' | 'declined' | 'awaiting'; n: number; words: string }> = [
    { key: 'going', n: tally.going, words: 'going' },
    // Maybe is a part only when someone said it: the bar's three named parts otherwise add up to who is invited.
    ...(tally.maybe > 0 ? [{ key: 'maybe' as const, n: tally.maybe, words: 'maybe' }] : []),
    { key: 'declined', n: tally.declined, words: 'can’t' },
    { key: 'awaiting', n: tally.awaiting, words: tally.awaiting === 1 ? 'hasn’t replied' : 'haven’t replied' },
  ];
  return (
    <div className="ch-hm-next__tally">
      <span className="ch-hm-next__bar" aria-hidden="true">
        {parts.map((p) => (p.n > 0 ? <i key={p.key} className={`is-${p.key}`} style={{ flexGrow: p.n }} /> : null))}
      </span>
      <span className="ch-hm-next__tf">
        <span className="ch-hm-next__counts ch-num">
          {parts.map((p) => (
            <span key={p.key} className={`is-${p.key}`}>
              <b>{p.n}</b> {p.words}
            </span>
          ))}
        </span>
        {tally.nudge && (
          <Link data-ctl="CTL-P002-079" href={tally.nudge.href} className="ch-hm-next__nudge" aria-label={tally.nudge.aria} onClick={() => chTrail('home nudge from up next')} data-ch-press="">
            <Icon icon={MessageSquare} size={15} />
            {tally.nudge.label}
          </Link>
        )}
      </span>
    </div>
  );
}
