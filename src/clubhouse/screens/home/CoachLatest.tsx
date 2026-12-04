'use client';

import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { useState, type MouseEvent } from 'react';
import type { ChCoachHome } from '../../data/home';
import type { ChYearKey } from '../../lib/class-year';
import { changeTone, formatSigned, formatToPar } from '../../lib/format';
import { haptic } from '../../lib/haptics';
import { rebuiltHref } from '../../shell/nav';
import { Avatar } from '../../ui/Avatar';
import { Badge } from '../../ui/Badge';
import { Button } from '../../ui/Button';
import { Icon } from '../../ui/Icon';
import { FigureRow } from '../../ui/Ledger';
import { Nine } from '../../ui/Nine';
import { NoData } from '../../ui/NoData';
import { RefreshNotice } from '../../ui/RefreshNotice';
import { EmptyState } from '../../ui/States';
import { Swap } from '../../ui/Swap';
import { carryTo } from '../../lib/carry';
import { carriedLatestRound } from './latest-carry';
import { firstName } from './model';
import { roundHref } from './player-links';
import { GirViz, PuttsViz, SgViz } from './RoundViz';
import { noCardNote, pageIndex, pageStep } from './latest-round-model';

/** `changeTone`'s class as FigureRow's tone: a strokes gained that rounds to zero stays plain. */
const figureTone = (t: string) => (t === 'is-gain' ? 'gain' : t === 'is-loss' ? 'loss' : undefined);

/**
 * The team's latest rounds on the coach's phone, in Player Home's "Your latest round" card (lay-01, owner 15 Nov 2026):
 * paged through the newest rounds the page loaded, each with its player, its scorecard inline, its three figures and the
 * way to the round's recap. The same `latestRounds` read the list drew before.
 */
export function CoachLatest({ data, covered, years }: { data: ChCoachHome['latestRounds']; covered: boolean; years?: Record<string, ChYearKey> }) {
  const [i, setI] = useState(0);
  // MO-15: which way the last page went, so the round slides in from the side tapped (‹ from the left, › from the right).
  const [dir, setDir] = useState<1 | -1>(1);
  const rounds = data.error ? [] : data.rounds;
  // A re-read (pull to refresh, the day's rollover) can bring fewer rounds than the page held: the page and its counter stay in range.
  const at = pageIndex(i, rounds.length);
  const r = rounds[at];
  const go = (d: 1 | -1) => {
    haptic('select');
    setDir(d);
    setI(pageStep(at, d, rounds.length));
  };
  const recap = r ? roundHref(r.id, 'coach') : null;
  // MO-13: Open recap leaves what the card shows for the review's skeleton, so its score has a hero to fly into.
  const carry = (e: MouseEvent<HTMLDivElement>) => {
    if (!r || !recap || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (!(e.target instanceof Element) || !e.target.closest('a.ch-ph-card__more')) return;
    const carried = carriedLatestRound(r);
    if (carried) carryTo(recap, carried);
  };
  const stats = r ? rebuiltHref(`/golf/dashboard/stats?player=${r.playerId}`) : null;
  return (
    <section className="ch-hm-sec ch-hm-sec--stat" aria-labelledby="ch-ph-tm-latest">
      <div className="ch-hm-sec__h ch-ph-sec__h">
        <h2 id="ch-ph-tm-latest">Latest rounds</h2>
        {rounds.length > 1 && (
          <span className="ch-ph-pg">
            <button data-ctl="CTL-P002-004" type="button" aria-label="Previous round" onClick={() => go(-1)} data-ch-press="">
              <Icon icon={ChevronLeft} size={18} />
            </button>
            <span className="ch-num" aria-live="polite">
              {at + 1} of {rounds.length}
            </span>
            <button data-ctl="CTL-P002-005" type="button" aria-label="Next round" onClick={() => go(1)} data-ch-press="">
              <Icon icon={ChevronRight} size={18} />
            </button>
          </span>
        )}
      </div>
      {data.error ? (
        <RefreshNotice code="CH-2202" title="Recent rounds didn’t load" body="Posted rounds are safe. Try again." covered={covered} />
      ) : !r ? (
        <EmptyState code="CH-2302" shape="rows" shapeCount={2} title="No rounds posted yet this season." body="The newest 18-hole round appears here as soon as a player posts it." />
      ) : (
        // MO-13: the card is the scope Open recap takes its score from (data-ch-share-scope, lib/share-morph.ts).
        <div className="ch-ph-card" data-ch-share-scope="" onClickCapture={carry}>
          {/* MO-15: a page slides the round across in the direction tapped (P002 21601); the card's frame and the
              sections under it take the new height at once and glide (ui/Swap glideAfter). */}
          <Swap swapKey={r.id} kind="slide" dir={dir} glideAfter=".ch-hm-sec">
            <div className="ch-ph-rd">
              <Avatar name={r.playerName} id={r.playerId} size="md" year={years?.[r.playerId] ?? null} />
              <span className="ch-ph-rd__b">
                <b>{r.playerName}</b>
                <span>{r.meta}</span>
              </span>
              <span className={'ch-hm-score ch-num' + (r.toPar != null && r.toPar < 0 ? ' is-under' : '')}>
                {/* MO-13: the score Open recap carries into the review's hero over the push. */}
                <b data-ch-share="round-score">{r.score}</b>
                <em>{formatToPar(r.toPar)}</em>
              </span>
            </div>
            {r.holes ? (
              <div className="ch-ph-nines ch-scoreboard">
                <Nine label="Out" holes={r.holes.filter((h) => h.n <= 9)} caption="Front nine" />
                <Nine label="In" holes={r.holes.filter((h) => h.n > 9)} caption="Back nine" />
              </div>
            ) : (
              <p className="ch-hm-muted" data-ch-code={data.holesError ? 'CH-2203' : 'CH-2303'}>
                {data.holesError ? 'Hole-by-hole scores didn’t load for this round. The total is right.' : noCardNote(r)}
              </p>
            )}
            <FigureRow
              items={[
                { label: 'GIR', value: r.gir ?? <NoData />, note: <GirViz gir={r.gir} /> },
                { label: 'Putts', value: r.putts ?? <NoData />, note: <PuttsViz putts={r.putts} /> },
                {
                  label: 'SG',
                  value: formatSigned(r.sg),
                  tone: figureTone(changeTone(r.sg, false)),
                  // S3 (owner decision 2 Dec): strokes gained left out, too few holes shot-tracked.
                  note: r.sgTracked ? <Badge>Tracked {r.sgTracked.n} of {r.sgTracked.of}</Badge> : <SgViz sg={r.sg} />,
                },
              ]}
            />
            {/* The round's own review; the player's stats where the review isn't rebuilt for coaches. */}
            {(recap || stats) && (
              <Button data-ctl="CTL-P002-006" variant="ghost" rightIcon={ArrowRight} href={(recap ?? stats)!} ahead={!!recap} className="ch-ph-card__more ch-btn--flush-end">
                {recap ? 'Open recap' : `${firstName(r.playerName)}’s stats`}
              </Button>
            )}
          </Swap>
        </div>
      )}
    </section>
  );
}
