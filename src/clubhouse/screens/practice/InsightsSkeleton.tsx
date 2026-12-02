import { LargeTitleSkeleton } from '../../ui/LargeTitle';
import { SkelLine, Skeleton } from '../../ui/States';

/**
 * Practice insights in waiting: the loaded page's own boxes (`.ch-prc-h`, `.ch-pin-controls`, `.ch-pin-grid`, the cards) with the
 * shared static bars inside, so nothing moves when the page lands. No stylesheet here: the route's loading file imports them on the
 * server, as the page does.
 */
export function InsightsSkeleton() {
  return (
    <main className="ch-page ch-prc ch-pin" data-ch="practice-insights" aria-busy="true" aria-label="Practice insights">
      <header className="ch-prc-h" aria-hidden="true">
        <div>
          <LargeTitleSkeleton width={220} />
          <p className="ch-prc-h__line">
            <SkelLine line={20} bar={12} width={180} />
          </p>
        </div>
      </header>
      <div className="ch-pin-controls" aria-hidden="true">
        <Skeleton width={200} height={38} radius={16} />
        <Skeleton width={240} height={32} radius={14} />
      </div>
      <div className="ch-pin-grid" aria-hidden="true">
        <section className="ch-prc-card ch-pin-lead">
          <SkelLine line={18} bar={12} width={160} />
          <SkelLine line={48} bar={36} width={120} />
          <SkelLine line={20} bar={12} width={240} />
          <SkelLine line={22} bar={14} width="80%" />
        </section>
        <section className="ch-prc-card ch-pin-areas">
          <SkelLine line={22} bar={14} width={170} />
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="ch-pin-area">
              <SkelLine line={22} bar={14} width="60%" />
              <Skeleton width="100%" height={8} radius={4} />
              <SkelLine line={18} bar={12} width="75%" />
            </div>
          ))}
        </section>
        <section className="ch-prc-card ch-pin-own">
          <SkelLine line={22} bar={14} width={150} />
          {[0, 1, 2].map((i) => (
            <SkelLine key={i} line={40} bar={14} width="70%" />
          ))}
        </section>
      </div>
    </main>
  );
}
