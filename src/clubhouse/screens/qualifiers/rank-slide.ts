'use client';

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { CH_DUR_MS, CH_EASE_IOS_CSS } from '../../lib/motion';
import { useChMotionMode, useChReducedMotion } from '../../lib/reduced-motion';
import { rankOrderChanged } from './model';

/** When the page (or any scroller in it) last scrolled. Module-level, like RouteFrame's popstate mark: one listener for the tab. */
let scrolledAt = -Infinity;
if (typeof window !== 'undefined') {
  window.addEventListener('scroll', () => (scrolledAt = performance.now()), { capture: true, passive: true });
}
/** A scroll this recent means the reader's finger or wheel is still on the page: the rows don't move under it. */
const SCROLL_QUIET_MS = 300;

/**
 * Whether the board's rows slide to their new ranks on this render (P009-B1). Only when a re-read changed the ranked
 * order (`rankOrderChanged`, against the order last drawn), and never with reduced motion or Animations off, mid-scroll,
 * with a scorecard tray or a sheet open (`held`, or any dialog up on the page). The board's plates take their new values
 * at once: a digit roll is kept for named figures (motion audit 2026-12-03, decision 3, W12; `.claude/rules/clubhouse.md`,
 * "Earned change"), and on this page that is the viewer's own standing ("You vs the line", parts.tsx), never a board row.
 *
 * The answer feeds each row's `<ViewTransition update>`: the slide rides the refresh's own transition, and a refresh
 * that changed no rank gives every row `update="none"`, so no view transition is started for it.
 */
export function useRankSlide(order: readonly string[], held: boolean): boolean {
  const reduced = useChReducedMotion();
  // The order last committed to the screen. A ref, not state: recording it must not draw the board again.
  const drawn = useRef<readonly string[] | null>(null);
  useEffect(() => {
    drawn.current = order;
  });
  const changed = rankOrderChanged(drawn.current, order);
  if (!changed || reduced || held) return false;
  // Only reached on a client re-render (the first render has no previous order), so the document is there to ask.
  if (performance.now() - scrolledAt < SCROLL_QUIET_MS) return false;
  return !document.querySelector(DIALOG_UP);
}

/**
 * A dialog that is up. One that is mounted but put away is not: the phone's notification drop (shell/Bell.tsx) stays
 * rendered, inert and hidden, so opening it only moves it, and counted here it stopped every slide on the phone.
 */
const DIALOG_UP = "[role='dialog']:not([inert], [aria-hidden='true']), dialog[open]";

/**
 * W7 (motion audit 2026-12-03): which rows a re-read actually moved, and by how many places (positive: up). A player who
 * climbs from fifth to second moves; the three he passed only step down one to make room, so they are not movers: the
 * rows kept in order are the longest run that kept its relative order (a longest increasing subsequence of the old
 * places), and every other row present in both orders is a mover. Rows that arrived or left are neither.
 */
export function rankMovers(prev: readonly string[], next: readonly string[]): Map<string, number> {
  const was = new Map(prev.map((id, i) => [id, i]));
  const both = next.filter((id) => was.has(id));
  const seq = both.map((id) => was.get(id)!);
  // Patience sort for the LIS, keeping back-pointers to recover which entries it holds.
  const tails: number[] = [];
  const back: number[] = new Array(seq.length).fill(-1);
  for (let i = 0; i < seq.length; i++) {
    let lo = 0;
    let hi = tails.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (seq[tails[mid]!]! < seq[i]!) lo = mid + 1;
      else hi = mid;
    }
    if (lo > 0) back[i] = tails[lo - 1]!;
    tails[lo] = i;
  }
  const kept = new Set<number>();
  for (let k = tails.length ? tails[tails.length - 1]! : -1; k >= 0; k = back[k]!) kept.add(k);
  const now = new Map(next.map((id, i) => [id, i]));
  const movers = new Map<string, number>();
  both.forEach((id, i) => {
    if (!kept.has(i)) movers.set(id, was.get(id)! - now.get(id)!);
  });
  return movers;
}

const NO_MOVERS: ReadonlyMap<string, number> = new Map();
/** How long a moved row's rank chip (+2, -1) stays after the slide. */
export const RANK_CHIP_MS = 1500;

/**
 * W7: the rows the latest re-read moved (rankMovers), on the render where the order changed and for RANK_CHIP_MS after,
 * so the board slides only those rows and gives each a chip saying how far it went. Empty on first paint.
 */
export function useRankMovers(order: readonly string[]): ReadonlyMap<string, number> {
  const drawn = useRef<readonly string[] | null>(null);
  const [shown, setShown] = useState<ReadonlyMap<string, number>>(NO_MOVERS);
  const now = rankOrderChanged(drawn.current, order) ? rankMovers(drawn.current!, order) : null;
  useEffect(() => {
    drawn.current = order;
  });
  const key = order.join('|');
  const fresh = useRef(now);
  fresh.current = now;
  useEffect(() => {
    const found = fresh.current;
    if (!found?.size) return;
    setShown(found);
    const t = window.setTimeout(() => setShown(NO_MOVERS), RANK_CHIP_MS);
    return () => window.clearTimeout(t);
  }, [key]);
  return now ?? shown;
}

/**
 * W7 for a list that has no view transition of its own (the tournaments field): after a re-read, each row `useRankMovers`
 * named slides from the place it was drawn at to its new one (translateY, the base beat on the iOS curve); rows that kept
 * their order hold still. Rows carry `data-rank-id`. Places are read from layout (offsetTop), so a scroll changes nothing.
 * Reduce Motion and Animations off: the rows take their places at once (the chip still says who moved).
 */
export function useMoverGlide(list: RefObject<HTMLElement | null>, order: readonly string[], moved: ReadonlyMap<string, number>) {
  const mode = useChMotionMode();
  const drawn = useRef(new Map<string, number>());
  const key = order.join('|');
  useLayoutEffect(() => {
    const rows = Array.from(list.current?.querySelectorAll<HTMLElement>('[data-rank-id]') ?? []);
    const before = drawn.current;
    const now = new Map<string, number>();
    for (const el of rows) now.set(el.dataset.rankId!, el.offsetTop);
    drawn.current = now;
    if (mode !== 'full' || !moved.size) return;
    for (const el of rows) {
      const id = el.dataset.rankId!;
      const was = before.get(id);
      if (!moved.has(id) || was == null || typeof el.animate !== 'function') continue;
      const dy = was - now.get(id)!;
      if (Math.abs(dy) < 1) continue;
      for (const a of el.getAnimations?.() ?? []) a.cancel();
      el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: CH_DUR_MS.base, easing: CH_EASE_IOS_CSS });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when the order changes; `moved` is read on that render
  }, [key, mode]);
}
