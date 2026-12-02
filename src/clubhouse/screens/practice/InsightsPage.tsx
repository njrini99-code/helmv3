'use client';

import { Printer } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import type { PlanArea } from '@/lib/coachhelm/v3/practice-plan/model';
import {
  areaMix,
  dayWords,
  HOURS_CAP_MIN,
  hoursCsv,
  hoursWeeks,
  hoursWords,
  insightWindow,
  INSIGHT_WEEKS,
  LEG_OF_AREA,
  LEG_WORDS,
  ownByPlayer,
  type ChAreaRow,
  type ChHoursWeek,
  type ChInsightsData,
  type ChInsightWeeks,
  type ChSgLeg,
  type ChSgRead,
} from '../../data/practice-insights-shape';
import { formatSigned } from '../../lib/format';
import { plural } from '../../lib/plural';
import { useChPhone } from '../../lib/use-phone';
import { PhoneTop } from '../../shell/phone-chrome';
import { Badge } from '../../ui/Badge';
import { Button } from '../../ui/Button';
import { DeltaChip } from '../../ui/DeltaChip';
import { ExportButton } from '../../ui/ExportButton';
import { LargeTitle } from '../../ui/LargeTitle';
import { BackLink } from '../../ui/Section';
import { Segmented } from '../../ui/Segmented';
import { EmptyState } from '../../ui/States';
import { AREA_WORDS } from './starters';

export type InsightsView = 'insights' | 'hours';
const HOME = '/golf/dashboard/practice';

const bucketWord = (b: ChAreaRow['bucket']) => (b === 'unassigned' ? 'Unassigned' : b === 'own' ? 'Own work' : AREA_WORDS[b]);
const sgFigure = (v: number | null) => (v == null ? '—' : formatSigned(v, 1));

/** What the strokes-gained read says when it has no figure: never a zero. */
function sgNone(read: ChSgRead): string | null {
  if (read.status === 'failed') return 'Strokes gained didn’t load';
  if (read.status === 'none') return 'No rounds in this window';
  if (read.status === 'thin') return `${plural(read.rounds, 'round')} in this window; strokes gained needs 3 from a player`;
  return null;
}

/** One strokes-gained part: its level a round in the window and, beside it, the change on the weeks before. */
function SgLine({ read, leg, weeks, since }: { read: ChSgRead; leg: ChSgLeg; weeks: ChInsightWeeks; since: string }) {
  if (read.status !== 'ready') return <p className="ch-pin-sg is-none">{sgNone(read)}</p>;
  const level = read.level[leg];
  if (level == null) return <p className="ch-pin-sg is-none">No {LEG_WORDS[leg].replace(/^SG /, '')} figure in this window</p>;
  return (
    <p className="ch-pin-sg">
      <span className="ch-pin-sg__w">{LEG_WORDS[leg]}</span>
      <b className="ch-num">{sgFigure(level)}</b>
      <span className="ch-pin-sg__w">a round since {since}</span>
      {read.change[leg] != null ? (
        <span className="ch-pin-sg__c">
          <DeltaChip value={read.change[leg]} se={read.se[leg]} better="higher" unit="sg" against={`than the ${weeks} weeks before`} />
          <span className="ch-pin-sg__w">vs the {weeks} weeks before</span>
        </span>
      ) : (
        <span className="ch-pin-sg__w">· nothing to compare in the {weeks} weeks before</span>
      )}
    </p>
  );
}

function AreaRow({ row, read, weeks, since }: { row: ChAreaRow; read: ChSgRead; weeks: ChInsightWeeks; since: string }) {
  const leg = row.bucket !== 'own' && row.bucket !== 'unassigned' ? LEG_OF_AREA[row.bucket as PlanArea] : undefined;
  return (
    <li className="ch-pin-area" data-bucket={row.bucket}>
      <div className="ch-pin-area__top">
        <b>{bucketWord(row.bucket)}</b>
        <span className="ch-num">
          {hoursWords(row.minutes)} <span className="ch-pin-area__pct">· {row.pct}%</span>
        </span>
      </div>
      <div className="ch-pin-bar" aria-hidden="true">
        <i style={{ width: `${row.pct}%` }} />
      </div>
      {leg && <SgLine read={read} leg={leg} weeks={weeks} since={since} />}
      {row.bucket === 'unassigned' && <p className="ch-pin-sg is-none">Blocks with no drill and no area. Add a drill to a block to place its minutes.</p>}
      {row.bucket === 'own' && <p className="ch-pin-sg is-none">Each player’s own lines, by player below.</p>}
    </li>
  );
}

/** The headline: the area with the most minutes, in words, with its strokes gained when it has a part of the game. */
function leadLine(rows: readonly ChAreaRow[], read: ChSgRead, since: string): string | null {
  const top = rows.find((r) => r.bucket !== 'own' && r.bucket !== 'unassigned');
  if (!top) return null;
  const head = `${top.pct}% of minutes on ${bucketWord(top.bucket).toLowerCase()}`;
  const leg = LEG_OF_AREA[top.bucket as PlanArea];
  if (!leg || read.status !== 'ready' || read.change[leg] == null) return head;
  return `${head} · ${LEG_WORDS[leg]} ${formatSigned(read.change[leg], 1)} since ${since}`;
}

function InsightsTab({ data, weeks }: { data: ChInsightsData; weeks: ChInsightWeeks }) {
  const w = insightWindow(data.today, weeks);
  const mix = useMemo(() => areaMix(data.practices, w.from, w.to), [data.practices, w.from, w.to]);
  const own = useMemo(() => ownByPlayer(data.practices, data.roster, w.from, w.to), [data.practices, data.roster, w.from, w.to]);
  const sg = data.sg[weeks];
  const since = dayWords(w.from, { month: 'short', day: 'numeric' });
  if (mix.practices === 0) {
    return (
      <EmptyState
        size="page"
        shape="chart"
        title="No published practice in these weeks"
        body="Insights reads published plans. Publish a plan and its minutes show here, beside the team’s strokes gained."
        action={<Button data-ctl="CTL-P017-103" href={HOME}>Go to Practice</Button>}
      />
    );
  }
  const lead = leadLine(mix.rows, sg.team, since);
  const ownRows = own.filter((p) => p.minutes > 0);
  return (
    <div className="ch-pin-grid">
      <section className="ch-prc-card ch-pin-lead" aria-labelledby="ch-pin-lead-h">
        <h2 id="ch-pin-lead-h" className="ch-pin-k">Planned in the last {weeks} weeks</h2>
        <p className="ch-pin-fig ch-num">{hoursWords(mix.total)}</p>
        <p className="ch-pin-sub ch-num">
          {plural(mix.practices, 'practice')} · {dayWords(w.from)} to {dayWords(data.today)}
          {mix.breakMinutes > 0 && ` · ${hoursWords(mix.breakMinutes)} of breaks left out`}
        </p>
        {lead && <p className="ch-pin-read">{lead}</p>}
        <SgLine read={sg.team} leg="total" weeks={weeks} since={since} />
      </section>

      <section className="ch-prc-card ch-pin-areas" aria-labelledby="ch-pin-areas-h">
        <h2 id="ch-pin-areas-h" className="ch-pin-h">Where the minutes went</h2>
        <ul className="ch-pin-list">
          {mix.rows.map((r) => (
            <AreaRow key={r.bucket} row={r} read={sg.team} weeks={weeks} since={since} />
          ))}
        </ul>
      </section>

      <section className="ch-prc-card ch-pin-own" aria-labelledby="ch-pin-own-h">
        <h2 id="ch-pin-own-h" className="ch-pin-h">Own work by player</h2>
        {ownRows.length === 0 ? (
          <p className="ch-pin-sg is-none">No own-work blocks in these weeks.</p>
        ) : (
          <ul className="ch-pin-list">
            {ownRows.map((p) => {
              const read = sg.players[p.id] ?? { status: 'none' as const };
              return (
                <li key={p.id} className="ch-pin-area">
                  <div className="ch-pin-area__top">
                    <b>{p.name}</b>
                    <span className="ch-num">
                      {hoursWords(p.minutes)} <span className="ch-pin-area__pct">· {plural(p.practices, 'practice')}</span>
                    </span>
                  </div>
                  <SgLine read={read} leg="total" weeks={weeks} since={since} />
                </li>
              );
            })}
          </ul>
        )}
        <p className="ch-pin-foot">Only coaches see this. A player’s strokes gained never reaches a teammate.</p>
      </section>

      <p className="ch-pin-foot ch-pin-span">
        Minutes come from published plans: a block’s drill area, else the area on the block, else Unassigned. A station’s share is its block’s minutes split evenly across its stations. Strokes gained is Team stats’ figure from tournament and qualifying rounds; practice rounds are left out.
      </p>
    </div>
  );
}

function WeekCard({ week, today }: { week: ChHoursWeek; today: string }) {
  const pct = Math.min(100, Math.round((week.minutes / HOURS_CAP_MIN) * 100));
  const over = week.minutes > HOURS_CAP_MIN;
  const current = today >= week.monday && today <= week.sunday;
  return (
    <section className="ch-prc-card ch-pin-week" aria-label={`Week of ${dayWords(week.monday)}`}>
      <header className="ch-pin-week__h">
        <div>
          <h3 className="ch-pin-h">
            Week of {dayWords(week.monday)}
            {current && <Badge tone="neutral">This week</Badge>}
          </h3>
          <p className="ch-pin-sub ch-num">
            {dayWords(week.monday, { month: 'short', day: 'numeric' })} to {dayWords(week.sunday, { month: 'short', day: 'numeric' })}
            {week.plannedMinutes > 0 && ` · ${hoursWords(week.plannedMinutes)} still planned`}
          </p>
        </div>
        <p className={'ch-pin-week__t ch-num' + (over ? ' is-over' : '')}>
          <b>{hoursWords(week.minutes)}</b> of 20 h
        </p>
      </header>
      <div className={'ch-pin-bar is-cap' + (over ? ' is-over' : '')} role="img" aria-label={`${hoursWords(week.minutes)} of 20 hours${over ? ', over' : ''}`}>
        <i style={{ width: `${pct}%` }} />
      </div>
      {week.rows.length === 0 ? (
        <p className="ch-pin-sg is-none">No published practice this week.</p>
      ) : (
        <table className="ch-pin-tbl">
          <thead>
            <tr>
              <th scope="col">Day</th>
              <th scope="col">Start</th>
              <th scope="col">End</th>
              <th scope="col" className="is-n">
                Minutes
              </th>
              <th scope="col" className="is-n">
                Own work
              </th>
            </tr>
          </thead>
          <tbody>
            {week.rows.map((p) => (
              <tr key={p.planId} className={p.upcoming ? 'is-planned' : undefined}>
                <th scope="row">
                  <span className="ch-pin-tbl__d">{dayWords(p.day)}</span>
                  <span className="ch-pin-tbl__p">
                    {p.title}
                    {p.upcoming && ' · Planned'}
                  </span>
                </th>
                <td className="ch-num">{p.allDay ? 'All day' : p.start}</td>
                <td className="ch-num">{p.allDay ? '—' : `${p.end}${p.endsNextDay ? ' (next day)' : ''}`}</td>
                <td className="ch-num is-n">{p.minutes}</td>
                <td className="ch-num is-n">{p.ownMinutes || '—'}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" colSpan={3}>
                Week
              </th>
              <td className="ch-num is-n">{week.minutes}</td>
              <td className="ch-num is-n">{week.ownMinutes || '—'}</td>
            </tr>
          </tfoot>
        </table>
      )}
    </section>
  );
}

function HoursTab({ data, weeks }: { data: ChInsightsData; weeks: ChInsightWeeks }) {
  const w = insightWindow(data.today, weeks);
  const list = useMemo(() => hoursWeeks(data.practices, w.from, w.to), [data.practices, w.from, w.to]);
  const any = list.some((wk) => wk.rows.length > 0);
  return (
    <div className="ch-pin-hours">
      <div className="ch-pin-draft" role="note">
        <b>Draft for compliance, not a certified record</b>
        <span>Planned minutes from published plans, Monday to Sunday on the team’s clock. The hours log with attendance is on Calendar, Hours.</span>
      </div>
      <div className="ch-pin-tools">
        <ExportButton data-ctl="CTL-P017-104" file={() => hoursCsv(list, data.teamName, { from: w.from, to: w.to })} done={(f) => `Practice hours exported · ${plural(f.rows.length, 'practice')}`} failed="Couldn’t export the practice hours" code="CH-13204" surface="practice.insights.hours" label="Export CSV" />
        <Button data-ctl="CTL-P017-105" variant="secondary" leftIcon={Printer} onClick={() => window.print()}>
          Print
        </Button>
        <Button data-ctl="CTL-P017-106" variant="ghost" href="/golf/dashboard/calendar/hours">
          Hours log on Calendar
        </Button>
      </div>
      {!any ? (
        <EmptyState size="page" shape="week" title="No published practice in these weeks" body="Planned hours read published plans. Publish a plan and its minutes show here." action={<Button data-ctl="CTL-P017-107" href={HOME}>Go to Practice</Button>} />
      ) : (
        list.map((wk) => <WeekCard key={wk.monday} week={wk} today={data.today} />)
      )}
    </div>
  );
}

/**
 * Practice insights (RULES.md E, F1 and F2), a coach's: where the planned minutes went with the team's strokes gained beside them,
 * and the planned practice hours a week. The window and the tab are the address's (`?view=hours&weeks=2`), kept in place with
 * `replaceState` so a switch never reloads the page: every window was read at once.
 */
export function InsightsPage({ data, view: initialView = 'insights', weeks: initialWeeks = 4 }: { data: ChInsightsData; view?: InsightsView; weeks?: ChInsightWeeks }) {
  const phone = useChPhone();
  const router = useRouter();
  const [view, setView] = useState<InsightsView>(initialView);
  const [weeks, setWeeks] = useState<ChInsightWeeks>(initialWeeks);
  const remember = (v: InsightsView, k: ChInsightWeeks) => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (v === 'hours') url.searchParams.set('view', 'hours');
    else url.searchParams.delete('view');
    if (k === 4) url.searchParams.delete('weeks');
    else url.searchParams.set('weeks', String(k));
    window.history.replaceState(window.history.state, '', url);
  };
  const title = view === 'hours' ? 'Practice hours' : 'Practice insights';
  return (
    <main className={'ch-page ch-prc ch-pin' + (phone ? ' is-phone' : '')} data-ch="practice-insights" aria-labelledby="ch-pin-title">
      {phone && <PhoneTop heading={false} title="Insights" back={{ label: 'Practice', onBack: () => router.push(HOME) }} />}
      {!phone && (
        <BackLink data-ctl="CTL-P017-108" href={HOME}>
          Practice
        </BackLink>
      )}
      <header className="ch-prc-h">
        <div>
          <LargeTitle id="ch-pin-title">{title}</LargeTitle>
          <p className="ch-prc-h__line">From published plans{data.teamName ? ` · ${data.teamName}` : ''}</p>
        </div>
      </header>
      <div className="ch-pin-controls">
        <Segmented<InsightsView>
          label="Insights or hours"
          block={phone}
          value={view}
          redraws
          options={[
            { value: 'insights', label: 'Insights' },
            { value: 'hours', label: 'Hours' },
          ]}
          onChange={(v) => {
            setView(v);
            remember(v, weeks);
          }}
        />
        <Segmented<string>
          label="Weeks"
          size="sm"
          block={phone}
          value={String(weeks)}
          options={INSIGHT_WEEKS.map((k) => ({ value: String(k), label: `${k} weeks` }))}
          onChange={(v) => {
            const k = Number(v) as ChInsightWeeks;
            setWeeks(k);
            remember(view, k);
          }}
        />
      </div>
      {view === 'hours' ? <HoursTab data={data} weeks={weeks} /> : <InsightsTab data={data} weeks={weeks} />}
    </main>
  );
}
