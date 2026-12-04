'use client';

import { ArrowDown, ArrowUp } from 'lucide-react';
import { Icon } from '../../ui/Icon';
import type { ChLineCrossing } from './rank-slide';

/**
 * W7 (motion audit 2026-12-03): the chip a moved leaderboard row carries for a moment after it slides (useRankMovers):
 * which way and how many places. It fades in over the quick beat and is gone when the moment ends. Hidden from VoiceOver:
 * the board's live line already says the standings changed, and each row reads its own position.
 * MO-5 (owner pick, 2026-12-03): a mover that crossed a line also says what it means ('▲2 · In on score'), in the gain
 * tone, the loss amber, or the plain ink for a tie the coach decides (`crossing`, rank-slide.ts lineCrossing).
 */
/** `className`: the chip's own look on a page that doesn't load qualifiers.css (the tournaments field). */
export function RankChip({ by, crossing = null, className = 'ch-qf-rankchip' }: { by: number; crossing?: ChLineCrossing | null; className?: string }) {
  const up = by > 0;
  const tone = crossing?.tone === 'tie' ? ' is-tie' : up ? ' is-gain' : ' is-loss';
  return (
    <span className={className + ' ch-num' + tone} aria-hidden="true" data-cross={crossing ? '' : undefined}>
      <Icon icon={up ? ArrowUp : ArrowDown} size={11} />
      {Math.abs(by)}
      {crossing && <span className="ch-qf-rankchip__says">{` · ${crossing.words}`}</span>}
    </span>
  );
}

/**
 * MO-5: the row a crossing moved takes the gain or loss tint for a moment, so the coach can trust the board moved for a
 * real round. Inside the row, so it rides the row's slide; shown at once, held the reveal beat, then faded on the reveal
 * beat (motion.css `ch-out`, opacity only). Animations off: the beats are 0 and only the chip says it.
 */
export function CrossWash({ tone }: { tone: ChLineCrossing['tone'] }) {
  return <span className={'ch-qf-crosswash is-' + tone} aria-hidden="true" />;
}
