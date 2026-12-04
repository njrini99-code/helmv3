'use client';

// Player Home's "Up next" card, exactly as it shipped on 2026-10-28 (db2f3766bf).
// The owner reverted player Home to its Oct 28 version permanently (2026-11-07);
// this card was later removed from HomePhone.tsx, so it lives here now.
import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import type { ChHomeEvent } from '../../data/home';
import { Avatar } from '../../ui/Avatar';
import { Icon } from '../../ui/Icon';
import { chTrail } from '../../lib/track';
import { useChClock, useChClockText } from '../../lib/use-clock';
import { LinkPending } from '../../shell/LinkPending';
import { TYPE_LABEL } from '../calendar/model';
import { TYPE_ICON } from '../calendar/views';
import { MarkBadge, markSub, useRowMark } from '../calendar/change-note';
import { MineBadge } from './CoachAsks';
import { eventHref, whenLabel } from './event-links';
import { asksForReply, UpNextReply, type ChReplyWrite } from './UpNextReply';
import { UpNextReplies, type ChUpNextTally } from './UpNextReplies';

/**
 * `children`: what closes the card (the player's countdown). `kicker`: the player's "Up next · Qualifier" (the coach's card
 * names the type alone). `reply`: the reply write (tests and preview pass their own). `tally`: the coach's replies and
 * Nudge (HOME-2, `upNextTally`); a player's card never passes it, so it renders as before.
 */
export function UpNext({ e, now, children, kicker, reply, tally }: { e: ChHomeEvent; now: Date | null; children?: ReactNode; kicker?: string; reply?: ChReplyWrite; tally?: ChUpNextTally | null }) {
  const t = useChClockText();
  const clock = useChClock();
  // P-14: a changed event wears a badge in the kicker and its old value struck under the range, until Got it.
  const mark = useRowMark()(e);
  const was = mark && !mark.change.partial ? markSub(e.location, mark.change, clock, false) : null;
  const when = whenLabel(e, now);
  const people = e.invitees ?? [];
  // NA-7: while the player's reply is due (or once they answered here) the card carries the reply row. Buttons can't sit
  // inside a link, so then the card is a plain box whose title link stretches over it (home.css `.ch-hm-next__open`),
  // and the reply row sits above that.
  const [answered, setAnswered] = useState(false);
  const asking = answered || asksForReply(e);
  // HOME-2: the coach's Nudge is a link of its own, so the card takes the same box with a stretched title link.
  const boxed = asking || !!tally;
  const open = () => chTrail('home open next event');
  const body = (
    <>
      <span className="ch-hm-next__k">
        <span className="ch-hm-next__type">
          <Icon icon={TYPE_ICON[e.type]} size={13} />
          {kicker ? `${kicker} · ${TYPE_LABEL[e.type]}` : TYPE_LABEL[e.type]}
          {mark && <MarkBadge change={mark.change} />}
        </span>
        <span className={'ch-hm-next__when ch-num' + (when.soon ? ' is-soon' : '')}>{t(when.text)}</span>
      </span>
      {boxed ? (
        <h2>
          <Link data-ctl="CTL-P002-077" href={eventHref(e)} className="ch-hm-next__open" onClick={open}>
            {e.title}
            <LinkPending />
          </Link>
        </h2>
      ) : (
        <h2>{e.title}</h2>
      )}
      <p className="ch-num">{[t(e.rangeLabel), e.location].filter(Boolean).join(' · ')}</p>
      {was && <p className="ch-hm-next__was ch-num">{was}</p>}
      {tally ? (
        <UpNextReplies tally={tally} />
      ) : e.invitees && people.length > 0 && (
        <span className="ch-hm-next__f">
          <span className="ch-hm-stack" aria-hidden="true">
            {people.slice(0, 5).map((n) => (
              <Avatar key={n} name={n} size="xs" />
            ))}
          </span>
          <span className="ch-hm-next__rsvp ch-num">
            {e.going != null ? (
              <>
                <b>{e.going}</b> of {people.length} going
              </>
            ) : (
              // An event that doesn't ask for replies (or whose replies didn't load) says who is on it, as the desk card does.
              `${people.length} invited`
            )}
          </span>
          <Icon icon={ChevronRight} size={17} />
        </span>
      )}
    </>
  );
  if (boxed) {
    return (
      <div className="ch-hm-next is-asking">
        {body}
        {asking && <UpNextReply e={e} write={reply} onAnswered={() => setAnswered(true)} />}
        {children}
      </div>
    );
  }
  return (
    <Link data-ctl="CTL-P002-073" href={eventHref(e)} className="ch-hm-next" onClick={open}>
      {body}
      {/* A player's own reply (their Home only; a coach's card never carries `mine`). */}
      <MineBadge mine={e.mine} />
      {children}
      <LinkPending />
    </Link>
  );
}
