/**
 * Q11 after the migration review (2026-12-02): `on_team` from golf_qualifier_entrant_names means an ACTIVE member.
 * An inactive or pending member is still on the team, so they stay in the field; only a removed member, or one with
 * no membership row, has left.
 */
import { describe, expect, it } from 'vitest';
import { entryOutOf, stillMember } from '../qualifier-adjustments';

describe('stillMember', () => {
  it('an active member is on the team', () => {
    expect(stillMember({ on_team: true, member_status: 'active' })).toBe(true);
  });
  it('an inactive or pending member is still on the team (not "Left team")', () => {
    expect(stillMember({ on_team: false, member_status: 'inactive' })).toBe(true);
    expect(stillMember({ on_team: false, member_status: 'pending' })).toBe(true);
  });
  it('a removed member, or one with no membership left, has left', () => {
    expect(stillMember({ on_team: false, member_status: 'removed' })).toBe(false);
    expect(stillMember({ on_team: false, member_status: null })).toBe(false);
    expect(stillMember({ on_team: false })).toBe(false);
  });
});

describe('entryOutOf', () => {
  it('reads WD and DQ from the entry status alone: no reason row is needed', () => {
    expect(entryOutOf('withdrawn')).toBe('withdrawn');
    expect(entryOutOf('disqualified')).toBe('disqualified');
    expect(entryOutOf('entered')).toBeNull();
    expect(entryOutOf(null)).toBeNull();
  });
});
