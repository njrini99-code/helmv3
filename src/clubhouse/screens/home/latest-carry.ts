import type { ChCarriedRound } from '../../lib/carry';
import { formatToPar } from '../../lib/format';
import type { ChLatestRound } from '../../data/home';
import { kickerDay, TYPE_LABEL } from '../rounds/labels';

/**
 * What Home's latest-round card shows about its round, carried into the review's skeleton (E-1, lib/carry.ts) as Team
 * rounds' rows carry theirs (TeamRounds carriedTeamRound), so "Open recap" pushes onto the round's own hero and its score
 * has a figure to fly into from the first frame (MO-13, lib/share-morph.ts). The kicker is the review's own (player · day
 * · kind of round). Null when the card doesn't know the day or the course: the review's plain skeleton block stays, and
 * the push plays alone.
 */
export function carriedLatestRound(r: ChLatestRound): ChCarriedRound | null {
  if (!r.date || !r.course) return null;
  return {
    kind: 'round',
    kicker: [r.playerName, kickerDay(r.date), r.kind ? TYPE_LABEL[r.kind] : null].filter(Boolean).join(' · '),
    course: r.course,
    score: String(r.score),
    toPar: formatToPar(r.toPar),
    under: r.toPar != null && r.toPar < 0,
    nine: false,
  };
}
