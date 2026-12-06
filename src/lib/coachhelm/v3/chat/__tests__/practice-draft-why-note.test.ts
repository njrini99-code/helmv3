import { describe, expect, it, vi } from 'vitest';

vi.mock('@/app/golf/actions/practice-publish', () => ({ publishPracticePlan: vi.fn() }));
vi.mock('@/app/actions/messages', () => ({ sendMessage: vi.fn() }));
// The card's sheet reads the team; an empty answer is enough for these tests.
const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: null, error: null }) };
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ from: () => q }) }));
vi.mock('../../practice-plan/flag', () => ({ isPracticeTabEnabled: () => true, isPracticePlansEnabled: () => true }));

import { PracticeDraftInput, helperNote, practiceDraft } from '../practice-draft';
import type { CoachChatContext } from '../context';
import type { PlanBodyV2, PlanWhy } from '../../practice-plan/model';

/**
 * Audit 1 Dec 2026, P0: the helper wrote why a block is there into the block's `note`, which is what players read. Its reasoning
 * now goes to the coach-only Why (`why.note`); the body players get has none of it.
 */
const block = (over: Record<string, unknown> = {}) => ({ id: 'b', kind: 'team', title: 'Warm-up', len: 30, place: 'Range', note: 'Your putting from 6 ft is the weak spot.', aim: '', because: null, routine: true, sources: [], alternatives: [], ...over });
const input = (blocks: unknown[]) => PracticeDraftInput.parse({ event_id: null, title: 'Plan', focus: '', place: '', minutes_asked: 60, groups: [], players: [], bring: [], blocks });
const ctx = { roster: [], team_id: 't1', team_name: 'Team', timezone: 'UTC' } as unknown as CoachChatContext;

describe('the helper’s reasoning stays with the coach', () => {
  it('joins the block note and each station’s note', () => {
    expect(helperNote({ note: 'Why', stations: [{ place: 'Back', note: 'Speed' }, { place: 'Front', note: '' }] } as never)).toBe('Why · Back: Speed');
  });
  it('a drafted plan’s body has no reasoning; the Why carries it', async () => {
    const stations = [{ id: 's1', place: 'Back', note: 'Lag from 30 ft', alternatives: [] }, { id: 's2', place: 'Front', note: '', alternatives: [] }];
    const built = await practiceDraft(ctx, input([block(), block({ id: 'c', kind: 'stations', title: 'Rotation', len: 30, note: '', stations, turn_min: 15, move_min: 0 })]), new Map());
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    const draft = built.card.draft as { body: PlanBodyV2; why: Record<string, PlanWhy> };
    expect(JSON.stringify(draft.body)).not.toContain('weak spot');
    expect(JSON.stringify(draft.body)).not.toContain('Lag from 30 ft');
    expect(draft.why.b?.note).toBe('Your putting from 6 ft is the weak spot.');
    expect(draft.why.c?.note).toContain('Back: Lag from 30 ft');
  });
});
