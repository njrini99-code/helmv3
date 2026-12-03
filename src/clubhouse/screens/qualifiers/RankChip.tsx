'use client';

import { ArrowDown, ArrowUp } from 'lucide-react';
import { Icon } from '../../ui/Icon';

/**
 * W7 (motion audit 2026-12-03): the chip a moved leaderboard row carries for a moment after it slides (useRankMovers):
 * which way and how many places. It fades in over the quick beat and is gone when the moment ends. Hidden from VoiceOver:
 * the board's live line already says the standings changed, and each row reads its own position.
 */
export function RankChip({ by }: { by: number }) {
  const up = by > 0;
  return (
    <span className={'ch-qf-rankchip ch-num' + (up ? ' is-up' : ' is-down')} aria-hidden="true">
      <Icon icon={up ? ArrowUp : ArrowDown} size={11} />
      {Math.abs(by)}
    </span>
  );
}
