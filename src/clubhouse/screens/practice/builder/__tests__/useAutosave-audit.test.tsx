import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlanBodyV2 } from '@/lib/coachhelm/v3/practice-plan/model';

/**
 * The builder's save from the Practice audit of 1 Dec 2026 and its RULES (R9, R14): an undone edit never leaves "Saving…", flush
 * says whether the server has what the tab shows, a quick leave keeps the edit, and a save another coach beat keeps this coach's
 * changes to re-apply. Every case rerenders: the hook's guards are refs, and a single render can't see them.
 */
const save = vi.fn();
vi.mock('@/app/golf/actions/practice-plans', () => ({ savePracticePlan: (...a: unknown[]) => save(...a) }));
vi.mock('@/app/golf/actions/coachhelm-practice-plans', () => ({ savePracticePlanDraft: vi.fn() }));
vi.mock('../../../../lib/track', () => ({ chReport: vi.fn() }));

import { keptMine, restoredDraft, useAutosave } from '../useAutosave';

const body = { v: 2, focus: '', notes: '', place: '', arrivalBufferMin: 15, bring: [], players: [], groups: [], variants: { main: { blocks: [] }, rain: null } } as unknown as PlanBodyV2;
const snap = (title: string) => ({ title, step: 'blocks' as const, body, why: {} });
const hook = (title: string, version = 1) => renderHook((p: { title: string }) => useAutosave({ planId: 'pl', version, snapshot: snap(p.title) }), { initialProps: { title } });

beforeEach(() => {
  vi.useFakeTimers();
  save.mockReset();
  window.sessionStorage.clear();
});
afterEach(() => vi.useRealTimers());

describe('the builder’s save', () => {
  it('P3 · an edit undone inside 800 ms goes back to Saved, and saves nothing', async () => {
    const h = hook('Thursday');
    h.rerender({ title: 'Thursday!' });
    expect(h.result.current.status).toBe('saving');
    h.rerender({ title: 'Thursday' });
    expect(h.result.current.status).toBe('saved');
    await act(() => vi.advanceTimersByTimeAsync(2000));
    expect(save).not.toHaveBeenCalled();
  });

  it('R9 · flush is ok only when the server has what the tab shows', async () => {
    save.mockResolvedValue({ success: true, version: 2 });
    const h = hook('A');
    h.rerender({ title: 'B' });
    let r: { ok: boolean; version: number } | undefined;
    await act(async () => {
      r = await h.result.current.flush();
    });
    expect(r).toEqual({ ok: true, version: 2 });
    save.mockResolvedValue({ success: false, error: 'Couldn’t save.' });
    h.rerender({ title: 'C' });
    await act(async () => {
      r = await h.result.current.flush();
    });
    expect(r?.ok).toBe(false);
  });

  it('a quick leave keeps the edit in this tab and starts the save now', async () => {
    save.mockReturnValue(new Promise(() => {}));
    const h = hook('A', 5);
    h.rerender({ title: 'B' });
    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });
    expect(save).toHaveBeenCalledTimes(1);
    expect(restoredDraft('pl', 5)?.title).toBe('B');
    // A copy made on another version is not put over a newer plan.
    expect(restoredDraft('pl', 6)).toBeNull();
  });

  it('R14 · a stale save names who saved and keeps this coach’s changes to re-apply', async () => {
    save.mockResolvedValue({ success: false, error: 'Another coach changed this plan.', stale: true, staleBy: 'Coach Lin' });
    const h = hook('A');
    h.rerender({ title: 'Mine' });
    await act(() => vi.advanceTimersByTimeAsync(900));
    expect(h.result.current.status).toBe('stale');
    expect(h.result.current.staleBy).toBe('Coach Lin');
    expect(keptMine('pl')?.title).toBe('Mine');
  });
});
