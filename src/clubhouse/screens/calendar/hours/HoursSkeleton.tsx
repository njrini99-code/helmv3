import { Skeleton, SkelLine } from '../../../ui/States';
import '../../../styles/hours.css';

const DAYS = [0, 1, 2, 3, 4, 5, 6];

/** The desktop week in waiting: the table's head, then a row a player (who, the seven days, the week, the days off). */
function TableSkeleton() {
  return (
    <div className="ch-hrs-tbl" aria-hidden="true">
      <div className="ch-hrs-tr ch-hrs-tr--head">
        <span>
          <Skeleton width={44} height={11} />
        </span>
        {DAYS.map((d) => (
          <span key={d} className="r">
            <Skeleton width={36} height={11} />
          </span>
        ))}
        <span className="r">
          <Skeleton width={36} height={11} />
        </span>
        <span className="r">
          <Skeleton width={48} height={11} />
        </span>
      </div>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <div key={i} className="ch-hrs-tr">
          <span className="ch-hrs-who">
            <Skeleton width={28} height={28} radius={14} />
            <span className="ch-hrs-who__t">
              <SkelLine line={21} bar={13} width={[120, 96, 132, 110, 88, 124][i]!} />
              <SkelLine line={18} bar={10} width={52} />
            </span>
          </span>
          {DAYS.map((d) => (
            <span key={d} className="r ch-hrs-td">
              <Skeleton width={22} height={13} />
            </span>
          ))}
          <span className="r ch-hrs-td">
            <Skeleton width={40} height={13} />
          </span>
          <span className="r ch-hrs-td">
            <Skeleton width={14} height={13} />
          </span>
        </div>
      ))}
    </div>
  );
}

/** The phone week in waiting: a player a block, the name and the week's figure, then the seven days under it. */
function ListSkeleton() {
  return (
    <ul className="ch-hrs-pl" aria-hidden="true">
      {[0, 1, 2, 3, 4].map((i) => (
        <li key={i} className="ch-hrs-pc">
          <div className="ch-hrs-pc__h">
            <Skeleton width={28} height={28} radius={14} />
            <span className="ch-hrs-pc__n">
              <SkelLine line={22} bar={14} width={[130, 104, 140, 116, 96][i]!} />
            </span>
            <Skeleton width={44} height={14} />
          </div>
          <ol className="ch-hrs-pc__days">
            {DAYS.map((d) => (
              <li key={d}>
                <Skeleton width={8} height={10} radius={3} />
                <Skeleton width={18} height={13} />
              </li>
            ))}
          </ol>
        </li>
      ))}
    </ul>
  );
}

/**
 * Route loading for Practice hours (CH-6480): the head, the week's line, the week (the table on desktop, a block a player on the
 * phone, switched in CSS since this renders on the server), then What counted with its first days' events, in the page's own
 * classes. It drew a 320px block and a 160px one, neither the table nor the cards.
 */
export function HoursSkeleton() {
  return (
    <main className="ch-hrs" aria-busy="true" aria-label="Loading practice hours" data-ch-code="CH-6480" data-canopy="">
      <header className="ch-hrs-h" data-canopy-head="tight">
        <div className="ch-hrs-h__t">
          <Skeleton width={80} height={14} />
          <Skeleton width={220} height={14} />
          <Skeleton width={280} height={44} radius={10} />
          <Skeleton width={260} height={16} />
        </div>
        <div className="ch-hrs-tools">
          <Skeleton width={210} height={36} radius={11} />
          <Skeleton width={96} height={36} radius={11} />
        </div>
      </header>
      <p className="ch-hrs-status" aria-hidden="true">
        <SkelLine line={21} bar={13} width={300} />
      </p>
      <div className="ch-hrs-sk-desk">
        <TableSkeleton />
      </div>
      <div className="ch-hrs-sk-phone">
        <ListSkeleton />
      </div>
      <section className="ch-sec" aria-hidden="true">
        <div className="ch-sec__head">
          <div className="ch-sec__titles">
            <SkelLine line={25} bar={16} width={120} />
            <SkelLine line={18} bar={10} width={230} />
          </div>
        </div>
        <div className="ch-hrs-ev">
          {[2, 1].map((lines, i) => (
            <div key={i} className="ch-hrs-ev__day">
              <div className="ch-hrs-ev__dt">
                <SkelLine line={18} bar={11} width={80} />
              </div>
              <div className="ch-hrs-ev__l">
                {Array.from({ length: lines }, (_, j) => (
                  <div key={j} className="ch-hrs-ln">
                    <span className="ch-hrs-ln__main">
                      <SkelLine line={21} bar={13} width={[180, 150, 200][i + j]!} />
                      <SkelLine line={18} bar={10} width={120} />
                    </span>
                    <span className="ch-hrs-ln__h">
                      <Skeleton width={28} height={14} />
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
