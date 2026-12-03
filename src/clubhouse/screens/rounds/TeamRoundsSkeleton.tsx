import { Skeleton, SkelLine } from '../../ui/States';
import '../../styles/rounds.css';
import { LargeTitleSkeleton } from '../../ui/LargeTitle';

/** The table's label row as TeamRounds draws it by month: Date, Player, Course, Tees, Type, Score, To par and the chevron's column. */
const HEAD: ReadonlyArray<{ w: number; cls?: string }> = [
  { w: 30 },
  { w: 40 },
  { w: 44 },
  { w: 30, cls: 'ch-trd-td--tee' },
  { w: 30 },
  { w: 34, cls: 'r' },
  { w: 38, cls: 'r' },
];

/**
 * The desktop book in waiting, in the loaded table's own classes and columns (`.ch-trd-tbl`, TeamRounds): the label
 * row, then a band and its rounds for each of the first two months, a 56px row a round, so the rows land where they load.
 */
function TableSkeleton() {
  return (
    <div className="ch-trd-tbl" aria-hidden="true">
      <div>
        <div className="ch-trd-tr ch-trd-tr--head">
          {HEAD.map((h, i) => (
            <span key={i} className={h.cls}>
              <Skeleton width={h.w} height={10} />
            </span>
          ))}
          <span />
        </div>
      </div>
      {[4, 3].map((rows, g) => (
        <div key={g}>
          <div className="ch-trd-grp">
            <div className="ch-trd-grp__c">
              <Skeleton width={g ? 96 : 120} height={14} />
              <span className="ch-trd-grp__m">
                <Skeleton width={150} height={11} />
              </span>
            </div>
          </div>
          {Array.from({ length: rows }, (_, i) => (
            <div key={i} className="ch-trd-tr">
              <span className="ch-trd-td--date">
                <Skeleton width={40} height={13} />
              </span>
              <span className="ch-trd-td--who">
                <Skeleton width={28} height={28} radius={14} />
                <Skeleton width={i % 2 ? '52%' : '64%'} height={13} />
              </span>
              <span className="ch-trd-td--course">
                <Skeleton width={i % 2 ? '58%' : '72%'} height={13} />
              </span>
              <span className="ch-trd-td--tee">
                <Skeleton width={64} height={20} radius={10} />
              </span>
              <span className="ch-trd-td--type">
                <Skeleton width={60} height={20} radius={10} />
              </span>
              <span className="r ch-trd-td--score">
                <Skeleton width={22} height={14} />
              </span>
              <span className="r ch-trd-td--par">
                <Skeleton width={22} height={14} />
              </span>
              <span className="ch-trd-td--go" />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/**
 * Route loading for Team rounds: the head (with the season's four figures beside the title on desktop, under it on the
 * phone), the tools, then the book: the table's label row and its rows on desktop, the first month's section and its
 * rows on the phone, in place.
 */
export function TeamRoundsSkeleton() {
  return (
    <main className="ch-rd ch-trd" aria-busy="true" aria-label="Loading team rounds" data-ch-code="CH-11413" data-canopy="">
      <header className="ch-rd-h" data-canopy-head="tight">
        <div>
          <Skeleton width={200} height={13} />
          <div style={{ height: 10 }} />
          <span className="ch-rd-sk-desk">
            <Skeleton width={190} height={36} radius={10} />
          </span>
          <LargeTitleSkeleton width={190} />
        </div>
        <span className="ch-rd-sk-desk">
          <Skeleton width={372} height={66} radius={12} />
        </span>
      </header>
      <span className="ch-rd-sk-phone">
        <Skeleton width="100%" height={76} radius={12} />
      </span>
      <div className="ch-rd-tools">
        <Skeleton width={260} height={38} radius={10} />
        <Skeleton width={160} height={38} radius={10} />
        <Skeleton width={190} height={34} radius={11} />
      </div>
      <div className="ch-rd-sk-desk">
        <TableSkeleton />
      </div>
      {/* The phone's book is a section a month, its rows on the Ledger's seams (the date, the player and course, the score). */}
      <div className="ch-rd-sk-phone">
        <div className="ch-rd-sk-sec ch-rd-sk-grp" aria-hidden="true">
          <SkelLine line={25} bar={17} width={132} />
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className="ch-rd-sk-row">
              <Skeleton width={44} height={39} radius={6} />
              <span>
                <SkelLine line={20.8} bar={14} width="54%" />
                <SkelLine line={20} bar={11} width="38%" />
              </span>
              <Skeleton width={28} height={22} radius={6} />
            </span>
          ))}
        </div>
      </div>
    </main>
  );
}
