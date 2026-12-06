import { Skeleton, SkelLine, SkelRows } from '../../ui/States';
import '../../styles/rounds.css';
import '../../styles/whats-new.css';
import { LargeTitleSkeleton } from '../../ui/LargeTitle';

/**
 * Route loading for What's new: the head, the filter, then two days as the page draws them, each a section with its day and
 * count over its Ledger rows (the time leading each row on desktop; on the phone it opens the line under the title). It drew a
 * bar and four loose blocks, the shape of no day.
 */
export function WhatsNewSkeleton() {
  return (
    <main className="ch-rd ch-wn" aria-busy="true" aria-label="Loading what’s new" data-ch-code="CH-13430" data-canopy="">
      <header className="ch-rd-h" data-canopy-head="tight">
        <div>
          <Skeleton width={150} height={13} />
          <div style={{ height: 10 }} />
          <span className="ch-rd-sk-desk">
            <Skeleton width={170} height={36} radius={10} />
          </span>
          {/* The phone's title block (CONS-13): the bar hides its own title while this shows, as it will once the page lands. */}
          <LargeTitleSkeleton width={170} />
        </div>
      </header>
      <div className="ch-rd-tools">
        <Skeleton width={340} height={34} radius={11} />
      </div>
      {[4, 3].map((rows, i) => (
        <section key={i} className="ch-sec" aria-hidden="true">
          <div className="ch-sec__head">
            <div className="ch-sec__titles">
              <SkelLine line={25} bar={16} width={i ? 80 : 96} />
              <SkelLine line={18} bar={10} width={i ? 64 : 72} />
            </div>
          </div>
          <div className="ch-rd-sk-desk">
            <SkelRows rows={rows} lead />
          </div>
          <div className="ch-rd-sk-phone">
            <SkelRows rows={rows} />
          </div>
        </section>
      ))}
    </main>
  );
}
