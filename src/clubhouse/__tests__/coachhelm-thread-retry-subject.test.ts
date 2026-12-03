import type { UIMessage } from 'ai';
import { describe, expect, it } from 'vitest';
import { buildAssistantTurn } from '../data/coachhelm-chat-thread';

/** A failed read is the model's own recovery only when a later read of the same tool covers the same players (audit sweep 2026-12-02). */

const msg = (parts: unknown[]) => ({ id: 'a1', role: 'assistant', parts }) as unknown as UIMessage;
const who = (id: string) => [{ kind: 'player', id, label: id }];
const step = (id: string, state: 'done' | 'failed', player: string, ref?: string) => ({
  type: 'data-progress',
  id,
  data: { label: `Reading ${player}`, tool: 'get_player_metrics', state, subjects: who(player), ...(ref ? { evidence_ref: ref } : {}) },
});
const env = (coverage: 'complete' | 'unavailable') => ({ summary: 's', measurements: [], series: [], coverage, coverage_note: coverage === 'unavailable' ? 'The read did not complete.' : null, as_of: '2026-10-20T00:00:00Z' });
const evidence = (id: string, ref: string, coverage: 'complete' | 'unavailable') => ({ type: 'data-evidence', id, data: { tool: 'get_player_metrics', ref, envelope: env(coverage) } });

const turn = (parts: unknown[]) => buildAssistantTurn(msg(parts), { isLast: true, busy: false });
const failedSteps = (t: ReturnType<typeof turn>) => t.steps.filter((s) => s.state === 'failed');

describe('a retried read hides the failure only for the same players', () => {
  it('hides it when the same player was read again', () => {
    const t = turn([step('p1', 'failed', 'eli', 'e1'), evidence('x1', 'e1', 'unavailable'), step('p2', 'done', 'eli', 'e2'), evidence('x2', 'e2', 'complete')]);
    expect(failedSteps(t)).toEqual([]);
  });

  it('keeps it when only another player read well afterwards', () => {
    const t = turn([step('p1', 'failed', 'eli', 'e1'), evidence('x1', 'e1', 'unavailable'), step('p2', 'done', 'cole', 'e2'), evidence('x2', 'e2', 'complete')]);
    expect(failedSteps(t)).toHaveLength(1);
  });
});
