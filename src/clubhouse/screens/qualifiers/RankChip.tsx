'use client';

import { ArrowDown, ArrowUp } from 'lucide-react';
import { Icon } from '../../ui/Icon';

/**
 * W7 (motion audit 2026-12-03): the chip a moved leaderboard row carries for a moment after it slides (useRankMovers):
 * which way and how many places. It fades in over the quick beat and is gone when the moment ends. Hidden from VoiceOver:
 * the board's live line already says the standings changed, and each row reads its own position.
 */
/** `className`: the chip's own look on a page that doesn't load qualifiers.css (the tournaments field). */
export function RankChip({ by, className = 'ch-qf-rankchip' }: { by: number; className?: string }) {
  const up = by > 0;
  return (
    <span className={className + ' ch-num' + (up ? ' is-gain' : ' is-loss')} aria-hidden="true">
      <Icon icon={up ? ArrowUp : ArrowDown} size={11} />
      {Math.abs(by)}
    </span>
  );
}
