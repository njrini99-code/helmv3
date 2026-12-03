/* eslint-disable jsx-a11y/aria-role -- role is a component prop (ClubhouseMarker), not an ARIA role */
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ClubhouseMarker } from '../../../shell/context';
import { RosterSkeleton } from '../RosterSkeleton';

afterEach(cleanup);

/**
 * Roster in waiting takes the reader's own desktop page. A player's is TeamRoster: the head with no actions, the team's
 * coaches, the toolbar and the face cards; nothing of the coach's page (Export, Invite players, Where the team sits). A
 * coach's keeps its head with the two actions.
 */
describe('RosterSkeleton by role', () => {
  it('CH-3401 a player: the head with no actions, then the team’s coaches, the toolbar and the team’s face cards', () => {
    const shellRole = 'player' as const;
    const { container } = render(
      <ClubhouseMarker role={shellRole}>
        <RosterSkeleton />
      </ClubhouseMarker>,
    );
    const desk = container.querySelector('main[data-ch-code="CH-3401"] > .ch-rs-skel-desk')!;
    expect([...desk.children].map((c) => c.className)).toEqual(['ch-rs-head', 'ch-rs-list ch-rs-list--team ch-rs-coaches ch-sheet', 'ch-rs-bar', 'ch-rs-faces ch-rs-faces--team']);
    // Nothing the coach's page has.
    expect(container.querySelector('.ch-rs-head__act')).toBeNull();
    expect(container.querySelector('.ch-rs-sp')).toBeNull();
    expect(container.querySelector('.ch-rs-top, .ch-rs-body')).toBeNull();
    expect(desk.querySelector('.ch-rs-head')!.children).toHaveLength(1);
    expect(desk.querySelectorAll('.ch-rs-coaches > .ch-rs-row:not(.ch-rs-row--head)')).toHaveLength(2);
    expect(desk.querySelectorAll('.ch-rs-faces--team > .ch-rs-face')).toHaveLength(6);
    // The phone's list is the player's Players.
    expect(container.querySelector('.ch-surface__title')!.textContent).toBe('Players');
  });

  it('CH-3401 a coach: the head keeps its two actions, and the team card, leaders and table beside the player follow', () => {
    const shellRole = 'coach' as const;
    const { container } = render(
      <ClubhouseMarker role={shellRole}>
        <RosterSkeleton />
      </ClubhouseMarker>,
    );
    expect(container.querySelectorAll('.ch-rs-head__act > .ch-skel')).toHaveLength(2);
    expect(container.querySelector('.ch-rs-top')).not.toBeNull();
    expect(container.querySelector('.ch-rs-coaches, .ch-rs-faces--team')).toBeNull();
    expect(container.querySelector('.ch-surface__title')!.textContent).toBe('Active');
  });
});
