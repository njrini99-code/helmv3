import type { ChTeamHub } from '../data/hub';

/**
 * Team Hub's tabs per role, and the `?tab=` parser. Kept out of the 'use client' TeamHub module: the server route
 * calls parseHubTab, and a function exported from a client module is only a client reference on the server.
 */
export type ChHubTab = 'home' | 'ann' | 'travel' | 'docs' | 'tasks';

export const HUB_TABS: Record<ChTeamHub['role'], ReadonlyArray<readonly [ChHubTab, string]>> = {
  player: [
    ['home', 'Home'],
    ['ann', 'Announcements'],
    ['travel', 'Travel'],
    ['docs', 'Documents'],
    ['tasks', 'Tasks'],
  ],
  coach: [
    ['home', 'Home'],
    ['ann', 'Announcements'],
    ['travel', 'Travel'],
    ['docs', 'Documents'],
    ['tasks', 'Tasks'],
  ],
};

/**
 * A phone's word for each section (S6, 10 Dec 2026): the five share a 402 row whole in one Segmented. A section's name is
 * what it shows ("Posts" on a phone, the strip's own word), so a voice user says what they see.
 */
export const HUB_TAB_SHORT: Partial<Record<ChHubTab, string>> = { ann: 'Posts', docs: 'Docs' };

/** `?tab=` for a deep link: a known tab for the role, else Home. */
export function parseHubTab(v: string | undefined, role: ChTeamHub['role']): ChHubTab {
  return HUB_TABS[role].find(([k]) => k === v)?.[0] ?? 'home';
}
