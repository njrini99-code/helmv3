import { Skeleton, SkelLine } from '../../ui/States';
import { SkeletonDeskHead } from './SkeletonDeskHead';
import { SkeletonHeroBar } from './SkeletonHeroBar';
import { SkeletonPhoneHero } from './SkeletonPhoneHero';
import '../../styles/home.css';

/** A card's title in waiting, in the card's own head (`.ch-h-pane__head`, 28px), so its body starts where it loads. */
function CardHead({ width }: { width: number }) {
  return (
    <div className="ch-h-pane__head">
      <Skeleton width={width} height={16} />
    </div>
  );
}

/** A wide card's head (`.ch-ph-game__h`): the title's line and the caption's line under it. */
function WideHead({ width }: { width: number }) {
  return (
    <div className="ch-ph-game__h">
      <div>
        <SkelLine line={28} bar={16} width={width} />
        <SkelLine line={18} bar={11} width={220} />
      </div>
    </div>
  );
}

/**
 * Desktop Home's dashboard in waiting, in the loaded grid's own classes (CoachHome and PlayerHome on a desk, `.ch-h-dash`):
 * the week's card on the left; Up next, the one feature card, and the latest round on the right; then the scoring card and
 * the game's card across both columns. Coach and player draw the same grid. The coach's Waiting on you cards are left out:
 * the page draws them only when something waits.
 */
function DeskDash() {
  return (
    <div className="ch-h-dash" aria-hidden="true">
      <div className="ch-h-dash__col">
        <div className="ch-h-dash__card">
          <div className="ch-h-pane">
            <CardHead width={90} />
            <div className="ch-h-days ch-well">
              {Array.from({ length: 7 }, (_, i) => (
                <span key={i} className="ch-h-day">
                  <SkelLine line={13.2} bar={9} width={24} />
                  <SkelLine line={17.6} bar={14} width={18} />
                  <span className="ch-h-day__m" />
                </span>
              ))}
            </div>
            <div className="ch-h-agenda">
              <div className="ch-h-agenda__label">
                <SkelLine line={17} bar={10} width={40} />
              </div>
              {[0, 1, 2].map((k) => (
                <div key={k} className="ch-h-agenda__row">
                  <Skeleton width={40} height={11} />
                  <span className="ch-h-agenda__txt">
                    <SkelLine line={19} bar={13} width={k === 1 ? '48%' : '64%'} />
                    <SkelLine line={20} bar={10} width={k === 2 ? '30%' : '42%'} />
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <div className="ch-h-dash__col">
        <Skeleton width="100%" height={128} radius={20} shape="feature" />
        <div className="ch-h-dash__card">
          <div className="ch-h-pane">
            <CardHead width={130} />
            <span className="ch-h-round__top">
              <span>
                <SkelLine line={20} bar={14} width={150} />
                <SkelLine line={18} bar={11} width={200} />
              </span>
              <Skeleton width={44} height={28} radius={8} />
            </span>
            <Skeleton width="100%" height={176} radius={12} shape="solid" />
          </div>
        </div>
      </div>
      <div className="ch-h-dash__card ch-h-dash__wide">
        <WideHead width={130} />
        <div style={{ height: 16 }} />
        <Skeleton width="100%" height={220} radius={12} shape="solid" />
      </div>
      <div className="ch-h-dash__card ch-h-dash__wide">
        <WideHead width={120} />
        {[0, 1, 2, 3].map((k) => (
          <SkelLine key={k} line={52} bar={13} width={k % 2 ? '52%' : '66%'} />
        ))}
      </div>
    </div>
  );
}

/** Route loading for Home: the same frame as the page, so nothing shifts when data lands. */
export function HomeSkeleton() {
  return (
    // Desktop draws the loading page with the framed head and the loaded dashboard's measure (`ch-h-main--dash`), as the
    // loaded page is, so nothing moves when the data lands. Not `--desk`: the phone hides that class, and this page
    // carries the phone's shape too.
    <main className="ch-h-main ch-h-main--dash" aria-busy="true" aria-label="Loading Home" data-ch-code="CH-2401" data-canopy="">
      <SkeletonHeroBar />
      {/* Phone: the page's own shape in the Mobile clubhouse pass (the date under its double rule, the greeting, the
          coach's brief or the player's keys around the green Up next card, then the first section under its rule and
          its rows), so the hand-off changes nothing but the words (F-37). */}
      <div className="ch-hm-skel" aria-hidden="true">
        <SkeletonPhoneHero />
        <div className="ch-hm-skel__body">
          <span className="ch-hm-skel__sec">
            <Skeleton width={96} height={17} />
          </span>
          {[0, 1, 2].map((k) => (
            <span key={k} className="ch-hm-skel__row">
              <Skeleton width={34} height={13} />
              <Skeleton width={k === 1 ? '46%' : '58%'} height={14} />
            </span>
          ))}
        </div>
      </div>
      {/* Desktop head in the reader's shape: the coach's brief, or the player's plain head. */}
      <SkeletonDeskHead />
      <DeskDash />
    </main>
  );
}
