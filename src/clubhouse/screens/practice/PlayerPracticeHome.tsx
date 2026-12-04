'use client';

import { ClipboardList } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { ChPlayerPracticeHome } from '../../data/practice-home-shape';
import { useNow } from '../../lib/use-now';
import { useChPhone } from '../../lib/use-phone';
import { PhoneTop } from '../../shell/phone-chrome';
import { Avatar } from '../../ui/Avatar';
import { Button } from '../../ui/Button';
import { Icon } from '../../ui/Icon';
import { LargeTitle } from '../../ui/LargeTitle';
import { EmptyState } from '../../ui/States';
import { stopsAt } from '../coachhelm/plan/player/PlayerPractice';
import { SectionBoundary } from '../../ui/SectionBoundary';
import { wholeFacts } from './facts';
import { PlanRows, WeekStrip } from './PracticeHome';

/** How many of the player's stops the home card shows before "Open plan": the one on now, the next, and one more. */
const HOME_STOPS = 3;

/**
 * Practice, the player's tab (S-PRC.ply-home): their own next practice drawn as their plan page draws it (one card, one drawing: `.ch-cpv .art`),
 * then the week's published plans and past ones. Never a draft, a Why or another group's stops: it reads live versions only.
 */
export function PlayerPracticeHome({ data, makeups = null }: { data: ChPlayerPracticeHome; makeups?: ReactNode }) {
  const phone = useChPhone();
  const none = !data.next && !data.upcoming.length && !data.past.length;
  const next = data.next;
  // Now and Next by this phone's clock, once a minute (tab scout 2026-12-03: they stayed as the page loaded). Until the first
  // tick (and on the server), or for stops without clock times, the loader's own flags stand, so hydration never disagrees.
  const ticking = useNow();
  const all = next ? (ticking && next.stops.some((s) => s.startsAt != null) ? stopsAt(next.stops, ticking.getTime()) : next.stops) : [];
  // Start at the stop that is on now (or next), so the card is about this minute, not 2:00.
  const at = Math.max(0, all.findIndex((s) => s.now || s.next));
  const stops = all.slice(at, at + HOME_STOPS);
  const [pastShown, setPastShown] = useState(20);
  // On a desk the week runs across the top and the next practice leads the left, its plans listed beside it.
  return (
    <main className={'ch-page ch-prc ch-prc--ply' + (phone ? ' is-phone' : '') + (next ? ' has-next' : '')} data-ch="practice" aria-labelledby="ch-prc-title">
      {phone && <PhoneTop start heading={false} title="Practice" />}
      <header className="ch-prc-h">
        <div>
          <LargeTitle id="ch-prc-title">Practice</LargeTitle>
          {next && <p className="ch-prc-h__line">{next.context}</p>}
        </div>
      </header>
      {/* Each section fails on its own (GAP-S-10): the rest of Practice keeps working. */}
      {next && (
        <SectionBoundary surface="practice.today" label="Your next practice" code="CH-13204">
        <div className="ch-cpv ch-cpv-ply ch-prc-today">
          <section className="art" aria-label="Next practice">
            <header className="art-h">
              <span className="tile">
                <Icon icon={ClipboardList} size={18} />
              </span>
              <div className="hd">
                <span className="t">{next.title}</span>
                <span className="m ch-num">{wholeFacts(next.when)}</span>
              </div>
            </header>
            {next.focus && <div className="focus">{next.focus}</div>}
            {next.group && (
              <div className="grpl">
                <span className="avs" aria-hidden="true">
                  {[...(next.group.me ? [next.group.me] : []), ...next.group.mates].slice(0, 3).map((m) => (
                    <Avatar key={m} name={m} size="xs" />
                  ))}
                </span>
                <span>
                  <b>Group {next.group.name}</b>
                  {next.group.mates.length > 0 && ` · with ${next.group.mates.join(' and ')}`}
                </span>
              </div>
            )}
          </section>
          {stops.length > 0 && (
            <section className="art" aria-label="Your stops">
              {stops.map((s) => (
                <div className="stop" key={s.time + s.place} aria-current={s.now ? 'step' : undefined}>
                  <span className="tm ch-num">{s.time}</span>
                  <div>
                    <div className="pl">{s.place}</div>
                    {s.line && <div className="dr">{wholeFacts(s.line)}</div>}
                  </div>
                  {s.now ? <span className="now">Now</span> : s.next ? <span className="nx">Next</span> : <span />}
                </div>
              ))}
            </section>
          )}
          <Button data-ctl="CTL-P017-039" variant="primary" href={next.planHref} className="ch-prc-today__go">
            {next.stops.length > stops.length ? `Open plan · ${next.stops.length} stops` : 'Open plan'}
          </Button>
        </div>
        </SectionBoundary>
      )}
      {makeups}
      {none ? (
        // L-081: the empty box was a dead end with no date and no way on; the calendar is where the team's practices are.
        <EmptyState
          compact
          kind="first-run"
          title="No plan yet"
          body="Your coach hasn’t published a plan for this practice yet."
          code="CH-13397"
          action={
            <Button data-ctl="CTL-P017-040" variant="ghost" href="/golf/dashboard/calendar">
              See calendar
            </Button>
          }
        />
      ) : (
        <section className="ch-prc-sec" aria-labelledby="ch-prc-wk">
          <h2 id="ch-prc-wk">This week</h2>
          <SectionBoundary surface="practice.week" label="This week" code="CH-13204">
            <WeekStrip week={data.week} player />
          </SectionBoundary>
        </section>
      )}
      <div className="ch-prc-ply__lists">
      {data.upcoming.length > 0 && (
        <section className="ch-prc-sec" aria-labelledby="ch-prc-up">
          <h2 id="ch-prc-up">Coming up</h2>
          <SectionBoundary surface="practice.upcoming" label="Coming up" code="CH-13204">
            <PlanRows rows={data.upcoming} label="Coming up" player />
          </SectionBoundary>
        </section>
      )}
      {data.past.length > 0 && (
        <section className="ch-prc-sec" aria-labelledby="ch-prc-past">
          <h2 id="ch-prc-past">Past plans</h2>
          <SectionBoundary surface="practice.past" label="Past plans" code="CH-13204">
            <PlanRows rows={data.past.slice(0, pastShown)} label="Past plans" player />
          </SectionBoundary>
          {data.past.length > pastShown && (
            <Button data-ctl="CTL-P017-152" onClick={() => setPastShown((n) => n + 20)}>
              Show more
            </Button>
          )}
        </section>
      )}
      </div>
    </main>
  );
}
