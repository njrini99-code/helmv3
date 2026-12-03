import * as React from 'react';
import { LedgerList, LedgerRow, ScrollPager, WeekStrip } from 'helmv3';

// ── The week strip that pages (Home, Calendar): WeekStrip hands its rows to ScrollPager when given onPage and around.
const LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
// Dots per day for three weeks of October: practice, lifts, a qualifier.
const DOTS = [
  [0, 2, 1, 2, 1, 2, 0],
  [0, 2, 1, 3, 2, 1, 1],
  [1, 2, 2, 1, 2, 0, 0],
];

// Week 0 starts Sunday Oct 11, 2026; today is Wednesday Oct 14.
function week(w: number) {
  return LETTERS.map((top, i) => {
    const d = new Date(Date.UTC(2026, 9, 11 + 7 * w + i));
    const dots = DOTS[((w % 3) + 3) % 3][i];
    const num = d.getUTCDate();
    return {
      date: d.toISOString().slice(0, 10),
      top,
      num,
      dots,
      isToday: w === 0 && i === 3,
      flag: w === 0 && i === 5 ? ('trip' as const) : undefined,
      label: `${NAMES[i]} ${num}, ${dots === 0 ? 'nothing on' : `${dots} ${dots === 1 ? 'event' : 'events'}`}`,
    };
  });
}

export const WeekStripPages = () => {
  const [w, setW] = React.useState(0);
  const [selected, setSelected] = React.useState('2026-10-14');
  return (
    <div style={{ maxWidth: 360 }}>
      <WeekStrip
        label="This week"
        days={week(w)}
        selected={selected}
        onSelect={setSelected}
        onPage={(dir) => setW((n) => n + dir)}
        around={{ prev: week(w - 1), next: week(w + 1) }}
      />
    </div>
  );
};

// ── The calendar's day: one page a swipe. The caller owns the pager's classes; the strip's snap classes ship in the
// kit, and the side pages are clipped to the page on show (--ch-pager-page-h), as the calendar does.
const pagerCss = `
.ds-day-page.is-side { max-height: var(--ch-pager-page-h, none); overflow: hidden; }
.ds-day-page { padding: 0 2px; box-sizing: border-box; }
.ds-day-page h3 { margin: 0 0 8px; font: var(--ch-type-headline); color: var(--ch-text-primary); }
`;

const DAYS = [
  {
    rows: [
      { lead: '7:00', title: 'Team lift', meta: 'Weight room · 45 min' },
      { lead: '2:30', title: 'Short game', meta: 'Oak Hollow CC · chipping green' },
      { lead: '6:00', title: 'Study hall', meta: 'Library · 2 hr' },
    ],
  },
  {
    rows: [
      { lead: '6:30', title: 'Qualifying round 2', meta: 'Pinehurst No. 2 · first tee 6:30' },
      { lead: '1:00', title: 'Scores posted', meta: 'Maya Okafor leads at 141' },
      { lead: '4:00', title: 'Range session', meta: 'Oak Hollow CC · wedges' },
    ],
  },
  {
    rows: [
      { lead: '7:00', title: 'Recovery', meta: 'Mobility · 30 min' },
      { lead: '3:00', title: '9 holes', meta: 'Oak Hollow CC · back nine' },
      { lead: '5:30', title: 'Travel meeting', meta: 'Clubhouse · invitational trip' },
    ],
  },
];

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// Day 0 is Wednesday Oct 14, 2026; the agendas repeat every three days.
function day(i: number) {
  const date = new Date(Date.UTC(2026, 9, 14 + i));
  const d = DAYS[(((i + 1) % 3) + 3) % 3];
  return { key: date.toISOString().slice(0, 10), title: `${WEEKDAYS[date.getUTCDay()]}, ${MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}`, rows: d.rows };
}

function DayPage({ i }: { i: number }) {
  const d = day(i);
  return (
    <>
      <h3>{d.title}</h3>
      <LedgerList label={d.title}>
        {d.rows.map((r) => (
          <LedgerRow key={r.lead + r.title} lead={r.lead} title={r.title} meta={r.meta} />
        ))}
      </LedgerList>
    </>
  );
}

export const DayPages = () => {
  const [i, setI] = React.useState(0);
  return (
    <div style={{ maxWidth: 360 }}>
      <style>{pagerCss}</style>
      <ScrollPager
        pageKey={day(i).key}
        className="ch-wks-pager"
        pageClassName="ch-wks-page ds-day-page"
        label="The day"
        onSettle={(dir) => setI((n) => n + dir)}
        prev={<DayPage i={i - 1} />}
        next={<DayPage i={i + 1} />}
      >
        <DayPage i={i} />
      </ScrollPager>
    </div>
  );
};
