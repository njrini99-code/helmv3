import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { Fragment } from 'react';
import type { ChPlayerAsks } from '../../data/player-home';
import { Badge } from '../../ui/Badge';
import { Icon } from '../../ui/Icon';
import { rebuiltHref } from '../../shell/nav';
import { LinkPending } from '../../shell/LinkPending';
import { plural } from '../../lib/plural';
import { RefreshNotice } from '../../ui/RefreshNotice';

/** "2 replies · 1 to acknowledge · 1 task due": only the parts that aren't zero. */
export function asksParts(asks: ChPlayerAsks | null | undefined): string[] {
  if (!asks) return [];
  return [
    asks.rsvps ? `${plural(asks.rsvps, 'reply', 'replies')}` : null,
    asks.acks ? `${asks.acks} to acknowledge` : null,
    asks.tasksDue ? `${plural(asks.tasksDue, 'task')} due` : null,
  ].filter((p): p is string => !!p);
}

/**
 * The player's "From your coach" row under Home's hero: what the coach is waiting on, as Team Hub lists it, and the way
 * there. Nothing waiting or a Hub not rebuilt for players: no row. A read that failed (`error`, `ChPlayerHome.asksError`)
 * says so in the row's place with Try again (CH-2225), never no row, which would read as nothing waiting. `covered`: the
 * page's notice (CH-1209) carries the one Try again.
 */
export function CoachAsks({ asks, error = false, covered = false }: { asks: ChPlayerAsks | null | undefined; error?: boolean; covered?: boolean }) {
  const parts = asksParts(asks);
  const hub = rebuiltHref('/golf/dashboard/team-hub', 'player');
  if (!hub) return null;
  if (error) return <RefreshNotice code="CH-2225" title="What your coach is waiting on didn’t load" body="Your replies and tasks are safe. Try again." covered={covered} />;
  if (!parts.length) return null;
  return (
    <Link data-ctl="CTL-P002-002" href={hub} className="ch-ph-asks">
      <span className="ch-ph-asks__k">From your coach</span>
      {/* Each part keeps to one line, so a wrap never strands its figure ("· 2" / "tasks due"); its dot leads it, so a line
          never ends in a stranded "·" either (F-0074). */}
      <span className="ch-ph-asks__v ch-num">
        {parts.map((p, i) => (
          <Fragment key={p}>
            {i > 0 && ' '}
            <span className="ch-ph-asks__p">
              {/* The dot is in the words for a reader; on a phone the stylesheet draws it between parts on a line instead. */}
              {i > 0 && <span className="ch-ph-asks__dot">· </span>}
              {p}
            </span>
          </Fragment>
        ))}
      </span>
      <Icon icon={ChevronRight} size={16} />
      <LinkPending />
    </Link>
  );
}

/** The player's own reply on Up next (`ChHomeEvent.mine`): a positive "You're going", a warning "Reply needed". */
export function MineBadge({ mine }: { mine: 'going' | 'needed' | null | undefined }) {
  if (mine === 'going') return <Badge tone="positive">You’re going</Badge>;
  if (mine === 'needed') return <Badge tone="warning">Reply needed</Badge>;
  return null;
}
