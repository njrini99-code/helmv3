'use client';

import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { useState, type MouseEvent } from 'react';
import type { ChCoachHome } from '../../data/home';
import type { ChYearKey } from '../../lib/class-year';
import { changeTone, formatSigned, formatToPar } from '../../lib/format';
import { haptic } from '../../lib/haptics';
import { rebuiltHref } from '../../shell/nav';
import { Avatar } from '../../ui/Avatar';
import { Badge } from '../../ui/Badge';
import { Button } from '../../ui/Button';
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
import { fullDay, noCardNote, pageIndex, roundSaid } from './latest-round-model';
import { plural } from '../../lib/plural';

/** `changeTone`'s class as FigureRow's tone: a strokes gained that rounds to zero stays plain. */
const figureTone = (t: string) => (t === 'is-gain' ? 'gain' : t === 'is-loss' ? 'loss' : undefined);

/**
 * The team's latest rounds on the coach's phone, in Player Home's "Your latest round" card (lay-01, owner 15 Nov 2026):
 * paged through the newest rounds the page loaded, each with its player, its scorecard inline, its three figures and the
 * way to the round's recap. The same `latestRounds` read the list drew before.
 *
 * HOME-8 (owner pick A, 3 Dec 2026): the pager is the rounds' players' faces, the one showing ringed, each a 44pt key that
 * jumps to it, so the coach sees whose rounds these are and opens the one that matters; the card ends "9 more rounds this
 * week" beside Team stats when This week counted more than it holds (`moreRounds`). `dir` keeps which way a jump went, for
 * the pager's slide. HOME-9: a jump tells VoiceOver whose round is showing, in one polite region (`roundSaid`).
 */
export function CoachLatest({ data, covered, years, moreRounds = null }: { data: ChCoachHome['latestRounds']; covered: boolean; years?: Record<string, ChYearKey>; /** HOME-8: the week's rounds past these (`moreThisWeek`); null draws no line. */ moreRounds?: number | null }) {
  const [i, setI] = useState(0);
  // MO-15 and HOME-8: which way the last jump went, so the round slides in from that side (ui/Swap).
  const [dir, setDir] = useState<1 | -1>(1);
  const [said, setSaid] = useState('');
  const rounds = data.error ? [] : data.rounds;
  // A re-read (pull to refresh, the day's rollover) can bring fewer rounds than the page held: the page and its counter stay in range.
  const at = pageIndex(i, rounds.length);
  const r = rounds[at];
  const jump = (j: number) => {
    if (j === at || !rounds[j]) return;
    haptic('select');
    setDir(j > at ? 1 : -1);
    setI(j);
    setSaid(roundSaid(rounds[j]!, j, rounds.length, true));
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
  const team = rebuiltHref('/golf/dashboard/stats');
  return (
    <section className="ch-hm-sec ch-hm-sec--stat" aria-labelledby="ch-ph-tm-latest">
      <div className="ch-hm-sec__h ch-ph-sec__h">
        <h2 id="ch-ph-tm-latest">Latest rounds</h2>
        {rounds.length > 1 && (
          <span className="ch-ph-faces" role="group" aria-label="Choose a round">
            {rounds.map((x, j) => (
              <button data-ctl="CTL-P002-088"
                key={x.id}
                type="button"
                className={'ch-ph-faces__k' + (j === at ? ' is-on' : '')}
                aria-pressed={j === at}
                onClick={() => jump(j)}
                data-ch-press=""
              >
                {/* Named by this hidden text, not an aria-label: axe's label-in-name rule (WCAG 2.5.3) counts the coin's
                    initials as drawn text an aria-label must contain. The coin is hidden from assistive tech either way. */}
                <span className="ch-sr-only">{`${x.playerName}, ${x.score}${x.date ? `, ${fullDay(x.date)}` : ''}`}</span>
                <Avatar name={x.playerName} id={x.playerId} size="sm" year={years?.[x.playerId] ?? null} />
              </button>
            ))}
          </span>
        )}
        {/* HOME-9: the one live region, empty until a jump, so the first paint says nothing and a jump says the round. */}
        <span className="ch-sr-only" aria-live="polite">
          {said}
        </span>
      </div>
      {data.error ? (
        <RefreshNotice code="CH-2202" title="Recent rounds didn’t load" body="Posted rounds are safe. Try again." covered={covered} />
      ) : !r ? (
        <EmptyState code="CH-2302" shape="rows" shapeCount={2} title="No rounds posted yet this season." body="The newest 18-hole round appears here as soon as a player posts it." />
      ) : (
        // MO-13: the card is the scope Open recap takes its score from (data-ch-share-scope, lib/share-morph.ts).
        <div className="ch-ph-card" data-ch-dir={dir} data-ch-share-scope="" onClickCapture={carry}>
          {/* MO-15: a jump slides the round across in the direction it went (P002 21601); the card's frame and the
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
                {data.holesError ? 'Hole-by-hole scores didn’t load for this round. The total is right.' : noCardNote(r, recap ? 'Open recap' : null)}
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
          {/* HOME-8: more were posted this week than the card holds; Team stats lists them. It is the week's, not the
              round's, so it stays out of the slide. */}
          {moreRounds != null && moreRounds > 0 && (
            <p className="ch-ph-card__also ch-num">
              <span>{plural(moreRounds, 'more round', 'more rounds')} this week</span>
              {team && (
                <Link data-ctl="CTL-P002-080" href={team} className="ch-ph-card__also-a">
                  Team stats
                </Link>
              )}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
