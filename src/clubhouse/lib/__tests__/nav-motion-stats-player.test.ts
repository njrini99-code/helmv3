import { describe, expect, it } from 'vitest';
import { chNavPath, classifyNav } from '../nav-motion';

/**
 * MO-7 (owner pick B, 2026-12-03): a player's stats is a page of its own on Stats' one route, so opening one pushes and
 * its Back pops, from Team stats, Home and Roster alike. Which player, the window, the filter and the tab are not part of
 * the page's identity, and no other route that names a player (Roster, CoachHelm) changes.
 */
const STATS = '/golf/dashboard/stats';
const tabRoots = ['/golf/dashboard', '/golf/dashboard/roster', STATS, '/golf/dashboard/calendar', '/golf/dashboard/messages'];

describe('a player’s stats is its own page (MO-7)', () => {
  it('names the player page, without the player, the window, the filter or the tab', () => {
    expect(chNavPath(STATS, '?player=p1')).toBe(`${STATS}?player`);
    expect(chNavPath(`${STATS}/`, '?window=last10&player=p2&tab=game')).toBe(`${STATS}?player`);
    expect(chNavPath(STATS, '?window=season')).toBe(STATS);
    expect(chNavPath(STATS)).toBe(STATS);
  });

  it('reads the same again from its own identity (the page showing is kept as chNavPath gives it)', () => {
    const shown = chNavPath(STATS, '?player=p1');
    const [path, search] = shown.split('?');
    expect(chNavPath(path!, search)).toBe(shown);
    // From the page showing to another player's address is no move at all: the same page.
    expect(classifyNav({ from: shown, to: `${STATS}?player=p2&window=last10`, tabRoots })).toBe('fade');
  });

  it('pushes from Team stats, Home and Roster into a player', () => {
    expect(classifyNav({ from: STATS, to: `${STATS}?player=p1&window=last10`, tabRoots })).toBe('push');
    expect(classifyNav({ from: '/golf/dashboard', to: `${STATS}?player=p1`, tabRoots })).toBe('push');
    expect(classifyNav({ from: '/golf/dashboard/roster', to: `${STATS}?player=p1&from=roster`, tabRoots })).toBe('push');
  });

  it('pops on Back to Team stats (the bar’s “Team” and the browser’s Back), and Forward pushes again', () => {
    expect(classifyNav({ from: chNavPath(STATS, '?player=p1'), to: `${STATS}?window=last10`, tabRoots, back: true })).toBe('pop');
    expect(classifyNav({ from: STATS, to: `${STATS}?player=p1`, tabRoots, back: true })).toBe('push');
  });

  it('a window or filter change on Team stats is still no page change', () => {
    expect(classifyNav({ from: STATS, to: `${STATS}?window=season`, tabRoots })).toBe('fade');
  });

  it('a section switch is still a switch', () => {
    expect(classifyNav({ from: chNavPath(STATS, '?player=p1'), to: '/golf/dashboard', tabRoots, tabBar: true })).toBe('fade');
  });

  it('leaves every other route that names a player on its path', () => {
    expect(chNavPath('/golf/dashboard/roster', '?player=p1')).toBe('/golf/dashboard/roster');
    expect(chNavPath('/golf/dashboard/coachhelm', '?view=deep-dive&player=p1')).toBe('/golf/dashboard/coachhelm');
    expect(chNavPath('/golf/dashboard/coachhelm', '?view=player&player=p1')).toBe('/golf/dashboard/coachhelm?view=player');
  });
});
