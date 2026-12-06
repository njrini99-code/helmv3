'use client';

import { useRouter } from 'next/navigation';
import { useChPhone } from '../../../lib/use-phone';
import { PhoneTop } from '../../../shell/phone-chrome';
import { SkelLine, SkelRows, Skeleton } from '../../../ui/States';
import { Surface } from '../../../ui/Surface';

/**
 * The page in waiting, in the loaded page's own shape (READ-S4): the green head with its four label rows, the two actions, the tabs
 * and the first section, so nothing jumps when the words land. A route skeleton by its mark (RouteFrame): the page crossfades in.
 * `chained`: the route's Suspense draws it after `loading.tsx` in the same place, so its bars do not wait a second time.
 */
export function ReadSkeleton({ chained = false }: { chained?: boolean } = {}) {
  const skel = chained ? 'chained' : undefined;
  const phone = useChPhone();
  const router = useRouter();
  const dos = (
    <article className="ch-hd-dos ch-hr-dos">
      <header className="ch-hd-dos__h">
        <SkelLine width="34%" line={18} bar={11} />
        <SkelLine width="82%" line={38} bar={26} />
        <SkelLine width="60%" line={38} bar={26} />
        <SkelRows rows={4} lead />
      </header>
      <div className="ch-hl-cact">
        <Skeleton width={148} height={40} radius={999} />
        <Skeleton width={96} height={40} radius={999} />
      </div>
    </article>
  );
  const first = (title: string, block: number) => (
    <div className="ch-hr-sec">
      <Surface>
        <div className="ch-hr-body">
          <SkelLine width={title} line={24} bar={16} />
          <Skeleton width="100%" height={block} radius={12} shape="solid" />
        </div>
      </Surface>
    </div>
  );
  if (phone) {
    return (
      <main className="ch-hl ch-hv ch-hr ch-hr-page is-phone" aria-busy="true" aria-label="Loading this read" data-skel={skel} data-ch-arrive="crossfade">
        <PhoneTop back={{ label: 'CoachHelm', onBack: () => router.back() }} title="Read" />
        <div className="ch-hr-skel" aria-hidden="true">
          {dos}
          <div className="ch-hr-tabs">
            <Skeleton width="100%" height={36} radius={999} />
          </div>
          {first('40%', 96)}
        </div>
      </main>
    );
  }
  return (
    <main className="ch-hl ch-hv ch-hr ch-hr-page is-desk" aria-busy="true" aria-label="Loading this read" data-skel={skel} data-ch-arrive="crossfade">
      <div className="ch-hr-skel" aria-hidden="true">
        <div className="ch-hr-skelhead">
          <SkelLine width={90} line={18} bar={11} />
          <SkelLine width={260} line={40} bar={28} />
          <SkelLine width={220} line={20} bar={12} />
        </div>
        <div className="ch-hd">
          <div className="ch-hd-rail">
            <SkelRows rows={5} trail />
          </div>
          <div className="ch-hd-main">
            <div className="ch-hr-stack">
              {dos}
              {first('30%', 120)}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
